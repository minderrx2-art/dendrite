// Command guidegen builds and checks the Dendrite milestone guides.
//
//	go run ./guides/tools/guidegen build [guide ...]
//	go run ./guides/tools/guidegen check [guide ...]
//	go run ./guides/tools/guidegen assemble GUIDE -through NN [-gaps] -out DIR
//
// Run it from anywhere inside documents/, the module root. A guide is a folder
// under guides/ whose index.html has data-page="guide". A guide name may be
// shortened to its prefix: m1 for m1-native-path.
//
// A guide's reference code lives in _steps/NN-slug/. Each step folder holds
// the files that step adds or replaces, at their paths in the reader's
// repository. The tree after step N is steps 01 to N copied over each other
// in order. A step may also hold _gaps/<path>: the same file with the
// reader's exercise bodies emptied, each marked TODO(you) in its doc comment.
// guides/AUTHORING.md describes the page markup.
//
// build writes generated.js: every source file under _steps, the line ranges
// of its Go declarations, and the captured output of every data-cmd and
// data-record on the page, each run in the tree assembled through the step
// whose <section data-step> encloses it. A data-cmd marked data-gaps runs in
// that tree with the step's gap files in place, to show what the reader sees
// before filling them in.
//
// check fails if generated.js is stale or incomplete, a listing names a
// missing file or declaration, a figure is not registered, a link or anchor
// is broken, or a step does not stand on its own. For every step N the
// assembled tree must be gofmt-clean, pass go vet and pass go test -race. Each
// gap file must differ from the reference only in its TODO(you) bodies,
// compile, and make its package's tests fail.
//
// assemble writes the tree after step N to DIR, so a reader can compare their
// repository with the reference. With -gaps it writes the reader's starting
// point instead: the gap files in place of the reference.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"html"
	"io/fs"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
)

func main() {
	if len(os.Args) < 2 {
		usage()
	}
	root, err := findRoot()
	if err != nil {
		fatal(err)
	}
	switch os.Args[1] {
	case "build":
		guides, err := findGuides(root, os.Args[2:])
		if err != nil {
			fatal(err)
		}
		for _, g := range guides {
			fmt.Println("·", g.Slug)
			if err := build(root, g); err != nil {
				fatal(fmt.Errorf("%s: %w", g.Slug, err))
			}
		}
	case "check":
		guides, err := findGuides(root, os.Args[2:])
		if err != nil {
			fatal(err)
		}
		var problems []string
		pages := []string{filepath.Join(root, "guides", "index.html")}
		for _, g := range guides {
			fmt.Println("·", g.Slug)
			for _, p := range check(root, g) {
				problems = append(problems, g.Slug+": "+p)
			}
			pages = append(pages, filepath.Join(g.Dir, "index.html"))
		}
		problems = append(problems, checkLinks(root, pages)...)
		for _, p := range problems {
			fmt.Println("✗", p)
		}
		if len(problems) > 0 {
			fmt.Printf("%d problem(s)\n", len(problems))
			os.Exit(1)
		}
		fmt.Println("✓ all checks passed")
	case "assemble":
		if len(os.Args) < 3 {
			usage()
		}
		set := flag.NewFlagSet("assemble", flag.ExitOnError)
		through := set.String("through", "", "the last step to include, by number: 07")
		out := set.String("out", "", "a new or empty directory to write the tree to")
		gaps := set.Bool("gaps", false, "write the gap files in place of the reference")
		set.Parse(os.Args[3:])
		guides, err := findGuides(root, os.Args[2:3])
		if err != nil {
			fatal(err)
		}
		g := guides[0]
		n := slices.IndexFunc(g.Steps, func(s string) bool { return strings.HasPrefix(s, *through+"-") })
		if n < 0 || *out == "" {
			fatal(fmt.Errorf("give -through with a step number of %s (%s) and -out", g.Slug, strings.Join(g.Steps, ", ")))
		}
		if entries, err := os.ReadDir(*out); err == nil && len(entries) > 0 {
			fatal(fmt.Errorf("%s is not empty", *out))
		}
		if err := assemble(g, n, *out, *gaps); err != nil {
			fatal(err)
		}
		fmt.Printf("wrote %s after step %s to %s\n", g.Slug, g.Steps[n], *out)
	default:
		usage()
	}
}

func usage() {
	fmt.Fprintln(os.Stderr, "usage: guidegen build|check [guide ...]\n       guidegen assemble GUIDE -through NN [-gaps] -out DIR")
	os.Exit(2)
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "guidegen:", err)
	os.Exit(1)
}

// findRoot walks up from the working directory to the module root, documents/.
func findRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		mod, err := os.ReadFile(filepath.Join(dir, "go.mod"))
		if err == nil && bytes.Contains(mod, []byte("module dendrite.local/documents")) {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", errors.New("run guidegen inside documents/ (the dendrite.local/documents module)")
		}
		dir = parent
	}
}

type guide struct {
	Dir   string
	Slug  string
	Steps []string // step folder names under _steps, NN-slug, in order
}

var stepName = regexp.MustCompile(`^\d\d-[a-z0-9-]+$`)

func findGuides(root string, names []string) ([]guide, error) {
	entries, err := os.ReadDir(filepath.Join(root, "guides"))
	if err != nil {
		return nil, err
	}
	var out []guide
	matched := map[string]bool{}
	for _, e := range entries {
		dir := filepath.Join(root, "guides", e.Name())
		page, err := os.ReadFile(filepath.Join(dir, "index.html"))
		if !e.IsDir() || err != nil || !bytes.Contains(page, []byte(`data-page="guide"`)) {
			continue
		}
		if len(names) > 0 {
			hit := ""
			for _, n := range names {
				n = strings.TrimPrefix(strings.Trim(filepath.ToSlash(n), "/"), "guides/")
				if n == e.Name() || strings.HasPrefix(e.Name(), n+"-") {
					hit = n
				}
			}
			if hit == "" {
				continue
			}
			matched[hit] = true
		}
		g := guide{Dir: dir, Slug: e.Name()}
		steps, _ := os.ReadDir(filepath.Join(dir, "_steps"))
		for _, s := range steps {
			if s.IsDir() && stepName.MatchString(s.Name()) {
				g.Steps = append(g.Steps, s.Name())
			}
		}
		sort.Strings(g.Steps)
		out = append(out, g)
	}
	for _, n := range names {
		n = strings.TrimPrefix(strings.Trim(filepath.ToSlash(n), "/"), "guides/")
		if !matched[n] {
			return nil, fmt.Errorf("no guide named %s", n)
		}
	}
	return out, nil
}

// ---------------------------------------------------------------- assembling a step

// assemble copies steps 0..n of g into dst, each over the ones before it.
// Gap files are skipped. When gaps is set, step n's gap files are written in
// place of the reference: the reader filled in every earlier step's gaps
// before reaching step n.
func assemble(g guide, n int, dst string, gaps bool) error {
	for i, step := range g.Steps[:n+1] {
		base := filepath.Join(g.Dir, "_steps", step)
		var later [][2]string // gap files, copied after the step's reference files
		err := filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() || d.Name() == ".DS_Store" {
				return err
			}
			rel, _ := filepath.Rel(base, p)
			if gapRel, ok := strings.CutPrefix(filepath.ToSlash(rel), "_gaps/"); ok {
				if gaps && i == n {
					later = append(later, [2]string{p, filepath.FromSlash(gapRel)})
				}
				return nil
			}
			return copyFile(p, filepath.Join(dst, rel))
		})
		if err != nil {
			return err
		}
		for _, c := range later {
			if err := copyFile(c[0], filepath.Join(dst, c[1])); err != nil {
				return err
			}
		}
	}
	return nil
}

func copyFile(from, to string) error {
	b, err := os.ReadFile(from)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	return os.WriteFile(to, b, 0o644)
}

// trees assembles each step at most once per guidegen run, with or without
// its gap files in place.
type trees struct {
	g   guide
	tmp string
	dir map[string]string
}

func newTrees(g guide) (*trees, error) {
	tmp, err := os.MkdirTemp("", "guidegen-")
	if err != nil {
		return nil, err
	}
	// On macOS the temporary directory is reached through a symlink, /var to
	// /private/var. The go command resolves its working directory, so -overlay
	// keys must use the resolved path or they silently match nothing.
	if real, err := filepath.EvalSymlinks(tmp); err == nil {
		tmp = real
	}
	return &trees{g: g, tmp: tmp, dir: map[string]string{}}, nil
}

func (t *trees) through(step string, gaps bool) (string, error) {
	name := step
	if gaps {
		name += "-gaps"
	}
	if d, ok := t.dir[name]; ok {
		return d, nil
	}
	n := slices.Index(t.g.Steps, step)
	if n < 0 {
		return "", fmt.Errorf("no step folder _steps/%s", step)
	}
	d := filepath.Join(t.tmp, name)
	if err := assemble(t.g, n, d, gaps); err != nil {
		return "", err
	}
	t.dir[name] = d
	return d, nil
}

// detours copies the guide's _detours module, its standalone Go examples, once.
func (t *trees) detours() (string, error) {
	if d, ok := t.dir["detours"]; ok {
		return d, nil
	}
	base, d := filepath.Join(t.g.Dir, "_detours"), filepath.Join(t.tmp, "detours")
	err := filepath.WalkDir(base, func(p string, e fs.DirEntry, err error) error {
		if err != nil || e.IsDir() || e.Name() == ".DS_Store" {
			return err
		}
		rel, _ := filepath.Rel(base, p)
		return copyFile(p, filepath.Join(d, rel))
	})
	if err != nil {
		return "", fmt.Errorf("_detours: %w", err)
	}
	t.dir["detours"] = d
	return d, nil
}

func (t *trees) close() { os.RemoveAll(t.tmp) }

// ---------------------------------------------------------------- generated.js

type generated struct {
	Hash    string                       `json:"hash"`
	Sources map[string]string            `json:"sources"`
	Decls   map[string]map[string][2]int `json:"decls"`
	Runs    map[string]run               `json:"runs"`
	Records map[string]json.RawMessage   `json:"records"`
}

type run struct {
	Cmd      string `json:"cmd"`
	Out      string `json:"out"`
	Exit     int    `json:"exit"`
	Volatile bool   `json:"volatile,omitempty"`
}

// request is one data-cmd or data-record found in a guide page.
type request struct {
	Kind     string // cmd or record
	Step     string // the enclosing <section data-step>
	Value    string
	Gaps     bool // run with the step's gap files in place
	Detour   bool // run in the guide's _detours module instead of a step's tree
	Volatile bool
}

// key is how guide.js finds the captured output. The same command can appear
// in several steps with different output, so commands are keyed by step.
// Figures look recordings up by command alone, so those must be unique.
func (r request) key() string {
	if r.Kind == "record" {
		return r.Value
	}
	if r.Detour {
		return "cmd:detours:" + r.Value
	}
	if r.Gaps {
		return "cmd:" + r.Step + ":gaps:" + r.Value
	}
	return "cmd:" + r.Step + ":" + r.Value
}

var (
	startTag = regexp.MustCompile(`<[a-zA-Z][^>]*>`)
	reqAttr  = regexp.MustCompile(`\sdata-(cmd|record)="([^"]*)"`)
	stepAttr = regexp.MustCompile(`\sdata-step="([^"]*)"`)
)

// requests lists the page's commands in order, each with its step.
func requests(page string) ([]request, []string) {
	var out []request
	var problems []string
	seen := map[string]bool{}
	step := ""
	for _, tag := range startTag.FindAllString(stripScripts(page), -1) {
		if strings.HasPrefix(tag, "<section") {
			step = ""
			if m := stepAttr.FindStringSubmatch(tag); m != nil {
				step = m[1]
			}
		}
		vol, gaps, detour := strings.Contains(tag, "data-volatile"), strings.Contains(tag, "data-gaps"), strings.Contains(tag, "data-detour")
		for _, m := range reqAttr.FindAllStringSubmatch(tag, -1) {
			values := []string{html.UnescapeString(m[2])}
			if m[1] == "record" { // one attribute may list several commands, separated by ;
				values = strings.Split(values[0], ";")
			}
			for _, v := range values {
				r := request{Kind: m[1], Step: step, Value: strings.TrimSpace(v), Gaps: gaps && m[1] == "cmd", Detour: detour && m[1] == "cmd", Volatile: vol}
				if step == "" && !r.Detour {
					problems = append(problems, fmt.Sprintf("data-%s=%q is outside a <section data-step>", r.Kind, r.Value))
					continue
				}
				if args := splitArgs(r.Value); len(args) == 0 || args[0] != "go" {
					problems = append(problems, fmt.Sprintf("data-%s=%q must start with go", r.Kind, r.Value))
					continue
				}
				if !seen[r.key()] {
					seen[r.key()] = true
					out = append(out, r)
				}
			}
		}
	}
	return out, problems
}

var scriptOrStyle = regexp.MustCompile(`(?s)<(script|style)\b.*?</(script|style)>`)

func stripScripts(page string) string { return scriptOrStyle.ReplaceAllString(page, "") }

// shown reports whether a file under _steps is published in generated.js.
func shown(name string) bool {
	switch filepath.Ext(name) {
	case ".go", ".yaml", ".yml", ".json", ".txt":
		return true
	}
	return filepath.Base(name) == "go.mod"
}

// sources reads every published file under _steps, keyed NN-slug/path, and
// under _detours, keyed detours/path.
func sources(g guide) (map[string]string, error) {
	out := map[string]string{}
	for _, tree := range [][2]string{{"_steps", ""}, {"_detours", "detours/"}} {
		base := filepath.Join(g.Dir, tree[0])
		err := filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() || !shown(d.Name()) {
				return err
			}
			b, err := os.ReadFile(p)
			if err != nil {
				return err
			}
			rel, _ := filepath.Rel(base, p)
			out[tree[1]+filepath.ToSlash(rel)] = string(b)
			return nil
		})
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return out, err
		}
	}
	return out, nil
}

func hashSources(src map[string]string) string {
	h := sha256.New()
	for _, k := range slices.Sorted(maps.Keys(src)) {
		fmt.Fprintf(h, "%s\x00%s\x00", k, src[k])
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

func declsOf(src map[string]string) (map[string]map[string][2]int, []string) {
	out := map[string]map[string][2]int{}
	var problems []string
	for name, text := range src {
		if !strings.HasSuffix(name, ".go") {
			continue
		}
		d, err := declRanges(name, text)
		if err != nil {
			problems = append(problems, fmt.Sprintf("%s: %v", name, err))
			continue
		}
		out[name] = d
	}
	return out, problems
}

// declRanges maps each top-level declaration to its first and last line,
// including its doc comment. Methods are keyed Recv.name, grouped const and var
// blocks by every name they declare.
func declRanges(name, src string) (map[string][2]int, error) {
	fset := token.NewFileSet()
	f, err := parser.ParseFile(fset, name, src, parser.ParseComments)
	if err != nil {
		return nil, err
	}
	out := map[string][2]int{}
	for _, d := range f.Decls {
		for _, k := range declKeys(d) {
			out[k] = [2]int{fset.Position(declStart(d)).Line, fset.Position(d.End()).Line}
		}
	}
	return out, nil
}

func declStart(d ast.Decl) token.Pos {
	switch d := d.(type) {
	case *ast.FuncDecl:
		if d.Doc != nil {
			return d.Doc.Pos()
		}
	case *ast.GenDecl:
		if d.Doc != nil {
			return d.Doc.Pos()
		}
	}
	return d.Pos()
}

func declKeys(d ast.Decl) []string {
	switch d := d.(type) {
	case *ast.FuncDecl:
		if d.Recv != nil && len(d.Recv.List) > 0 {
			return []string{recvName(d.Recv.List[0].Type) + "." + d.Name.Name}
		}
		return []string{d.Name.Name}
	case *ast.GenDecl:
		var keys []string
		for _, s := range d.Specs {
			switch s := s.(type) {
			case *ast.TypeSpec:
				keys = append(keys, s.Name.Name)
			case *ast.ValueSpec:
				for _, n := range s.Names {
					if n.Name != "_" {
						keys = append(keys, n.Name)
					}
				}
			}
		}
		return keys
	}
	return nil
}

func recvName(e ast.Expr) string {
	switch t := e.(type) {
	case *ast.StarExpr:
		return recvName(t.X)
	case *ast.IndexExpr:
		return recvName(t.X)
	case *ast.IndexListExpr:
		return recvName(t.X)
	case *ast.Ident:
		return t.Name
	}
	return "?"
}

func build(root string, g guide) error {
	src, err := sources(g)
	if err != nil {
		return err
	}
	decls, problems := declsOf(src)
	if len(problems) > 0 {
		return errors.New(strings.Join(problems, "\n"))
	}
	gen := generated{Hash: hashSources(src), Sources: src, Decls: decls, Runs: map[string]run{}, Records: map[string]json.RawMessage{}}
	page, err := os.ReadFile(filepath.Join(g.Dir, "index.html"))
	if err != nil {
		return err
	}
	reqs, problems := requests(string(page))
	if len(problems) > 0 {
		return errors.New(strings.Join(problems, "\n"))
	}
	t, err := newTrees(g)
	if err != nil {
		return err
	}
	defer t.close()
	for _, r := range reqs {
		where, dir := r.Step, ""
		if r.Detour {
			where = "detours"
			dir, err = t.detours()
		} else {
			dir, err = t.through(r.Step, r.Gaps)
		}
		if err != nil {
			return err
		}
		args := splitArgs(r.Value)
		fmt.Printf("  %s $ %s%s\n", where, r.Value, map[bool]string{true: "   (with the gaps)"}[r.Gaps])
		out, code := runCapture(dir, args[0], args[1:])
		out = sanitize(root, dir, out)
		switch r.Kind {
		case "cmd":
			gen.Runs[r.key()] = run{Cmd: r.Value, Out: out, Exit: code, Volatile: r.Volatile}
		case "record":
			if code != 0 {
				return fmt.Errorf("data-record %q exited %d:\n%s", r.Value, code, out)
			}
			raw, err := parseJSON(out)
			if err != nil {
				return fmt.Errorf("data-record %q: %v", r.Value, err)
			}
			gen.Records[r.key()] = raw
		}
	}
	return writeJS(filepath.Join(g.Dir, "generated.js"), "Book.setGenerated", gen)
}

// goEnv keeps every go command offline and repeatable: modules come from the
// local cache only, go.mod and go.sum are never rewritten, and tests always run.
func goEnv() []string {
	return append(os.Environ(), "GOFLAGS=-mod=readonly -count=1", "GOPROXY=off", "GOWORK=off", "GOTOOLCHAIN=local")
}

// runCapture runs a program in dir and returns its interleaved stdout and
// stderr and its exit code.
func runCapture(dir, prog string, args []string) (string, int) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, prog, args...)
	cmd.Dir, cmd.Env = dir, goEnv()
	var buf bytes.Buffer
	cmd.Stdout, cmd.Stderr = &buf, &buf
	err := cmd.Run()
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		return buf.String(), exit.ExitCode()
	case err != nil:
		return buf.String() + "\n" + err.Error(), -1
	}
	return buf.String(), 0
}

func command(dir string, limit time.Duration, prog string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	cmd := exec.CommandContext(ctx, prog, args...)
	cmd.Dir, cmd.Env = dir, goEnv()
	out, err := cmd.CombinedOutput()
	return string(out), err
}

var (
	tempPath  = regexp.MustCompile(`/(?:private/)?(?:var/folders|tmp)/[^\s:]*?/(?:go-build|guidegen-)[^\s/:]*/`)
	okLine    = regexp.MustCompile(`(?m)^(ok|FAIL)(\s+\S+)\s+(?:[0-9.]+s|\(cached\))(.*)$`)
	testTime  = regexp.MustCompile(`\(\d+\.\d+s\)`)
	buildLine = regexp.MustCompile(`(?m)^# [^\n]*\n`)
)

// sanitize removes machine-specific paths and timings from captured output,
// so pages never carry a user name, a temporary directory or a stopwatch.
func sanitize(root, dir, out string) string {
	out = strings.ReplaceAll(out, dir+string(filepath.Separator), "")
	out = strings.ReplaceAll(out, dir, ".")
	out = strings.ReplaceAll(out, root, "…/documents")
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		out = strings.ReplaceAll(out, home, "~")
	}
	out = tempPath.ReplaceAllString(out, "$$WORK/")
	out = okLine.ReplaceAllString(out, "$1$2$3")
	out = testTime.ReplaceAllString(out, "(0.00s)")
	return out
}

func splitArgs(s string) []string {
	var out []string
	var cur strings.Builder
	quote, in := rune(0), false
	for _, r := range s {
		switch {
		case quote != 0 && r == quote:
			quote = 0
		case quote != 0:
			cur.WriteRune(r)
		case r == '"' || r == '\'':
			quote, in = r, true
		case r == ' ' || r == '\t':
			if in {
				out = append(out, cur.String())
				cur.Reset()
				in = false
			}
		default:
			cur.WriteRune(r)
			in = true
		}
	}
	if in {
		out = append(out, cur.String())
	}
	return out
}

// parseJSON accepts one JSON value or one value per line (returned as an array).
func parseJSON(out string) (json.RawMessage, error) {
	out = strings.TrimSpace(out)
	if json.Valid([]byte(out)) {
		return json.RawMessage(out), nil
	}
	var items []json.RawMessage
	for _, ln := range strings.Split(out, "\n") {
		ln = strings.TrimSpace(ln)
		if ln == "" {
			continue
		}
		if !json.Valid([]byte(ln)) {
			return nil, fmt.Errorf("output is neither JSON nor JSON lines: %.80q", ln)
		}
		items = append(items, json.RawMessage(ln))
	}
	return json.Marshal(items)
}

func writeJS(path, fn string, v any) error {
	b, err := json.MarshalIndent(v, "", " ")
	if err != nil {
		return err
	}
	var buf bytes.Buffer
	buf.WriteString("// Code generated by guides/tools/guidegen; DO NOT EDIT.\n")
	buf.WriteString(fn + "(")
	buf.Write(b)
	buf.WriteString(");\n")
	// Write a temporary file and rename it, so a page or a concurrent build
	// never reads a half-written file.
	tmp := fmt.Sprintf("%s.%d.tmp", path, os.Getpid())
	if err := os.WriteFile(tmp, buf.Bytes(), 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// ---------------------------------------------------------------- check

var (
	declAttr   = regexp.MustCompile(`\sdata-decl="([^"]*)"`)
	srcAttr    = regexp.MustCompile(`\sdata-src="([^"]*)"`)
	figureAttr = regexp.MustCompile(`\sdata-figure="([^"]*)"`)
	drawAttr   = regexp.MustCompile(`\sdata-draw="([^"]*)"`)
	h2NoID     = regexp.MustCompile(`<h2(\s[^>]*)?>`)
	figureDef  = regexp.MustCompile(`Book\.figure\(\s*['"]([^'"]+)['"]`)
	drawDef    = regexp.MustCompile(`Book\.draw\(\s*['"]([^'"]+)['"]`)
	termAttr   = regexp.MustCompile(`\sdata-term="([^"]*)"`)
	termDef    = regexp.MustCompile(`\bT\(\s*'([a-z0-9-]+)'`)
	detourID   = regexp.MustCompile(`\sid="detour-[a-z0-9-]+"`)
	genHash    = regexp.MustCompile(`"hash": "([0-9a-f]+)"`)
	idAttr     = regexp.MustCompile(`\sid="([^"]+)"`)
	declNorm   = regexp.MustCompile(`^\(\*?([A-Za-z0-9_]+)\)\.`)
)

func normDecl(name string) string { return declNorm.ReplaceAllString(strings.TrimSpace(name), "$1.") }

func check(root string, g guide) []string {
	var problems []string
	add := func(format string, args ...any) { problems = append(problems, fmt.Sprintf(format, args...)) }
	pageBytes, err := os.ReadFile(filepath.Join(g.Dir, "index.html"))
	if err != nil {
		return []string{err.Error()}
	}
	page := stripScripts(string(pageBytes))
	for _, m := range h2NoID.FindAllStringSubmatch(page, -1) {
		if !strings.Contains(m[0], ` id="`) {
			add("index.html: every <h2> needs an id (%s)", m[0])
		}
	}
	// Every step folder has exactly one section, and every section names a step.
	sections := map[string]int{}
	for _, m := range stepAttr.FindAllStringSubmatch(page, -1) {
		sections[m[1]]++
		if !slices.Contains(g.Steps, m[1]) {
			add("<section data-step=%q> has no folder _steps/%s", m[1], m[1])
		}
	}
	for _, s := range g.Steps {
		if sections[s] != 1 {
			add("_steps/%s needs exactly one <section data-step=%q> (found %d)", s, s, sections[s])
		}
	}
	// generated.js must be fresh and hold every command on the page.
	src, err := sources(g)
	if err != nil {
		return append(problems, err.Error())
	}
	reqs, reqProblems := requests(page)
	problems = append(problems, reqProblems...)
	if genBytes, err := os.ReadFile(filepath.Join(g.Dir, "generated.js")); err != nil {
		add("generated.js missing: run guidegen build")
	} else {
		s := string(genBytes)
		if h := genHash.FindStringSubmatch(s); h == nil || h[1] != hashSources(src) {
			add("generated.js is stale: run guidegen build")
		}
		var gen generated
		body := strings.TrimSuffix(strings.TrimSpace(s[strings.Index(s, "(")+1:]), ");")
		if err := json.Unmarshal([]byte(body), &gen); err != nil {
			add("generated.js does not parse: %v", err)
		}
		for _, r := range reqs {
			_, inRuns := gen.Runs[r.key()]
			_, inRecords := gen.Records[r.key()]
			if !inRuns && !inRecords {
				add("step %s: data-%s=%q has no captured output: run guidegen build", r.Step, r.Kind, r.Value)
			}
		}
	}
	// Listings must name real files and declarations.
	decls, declProblems := declsOf(src)
	problems = append(problems, declProblems...)
	for _, tag := range startTag.FindAllString(page, -1) {
		m := srcAttr.FindStringSubmatch(tag)
		if m == nil {
			if declAttr.MatchString(tag) {
				add("a listing with data-decl needs data-src: %s", tag)
			}
			continue
		}
		file := m[1]
		if _, ok := src[file]; !ok {
			add("listing names %s, which is not under _steps", file)
			continue
		}
		if d := declAttr.FindStringSubmatch(tag); d != nil {
			for _, name := range strings.Split(d[1], ",") {
				if _, ok := decls[file][normDecl(name)]; !ok {
					add("listing names %s in %s, which does not exist", normDecl(name), file)
				}
			}
		}
	}
	// Figures and drawings must be registered in figures.js.
	figs, _ := os.ReadFile(filepath.Join(g.Dir, "figures.js"))
	defined := map[string]bool{}
	for _, m := range figureDef.FindAllStringSubmatch(string(figs), -1) {
		defined["figure:"+m[1]] = true
	}
	for _, m := range drawDef.FindAllStringSubmatch(string(figs), -1) {
		defined["draw:"+m[1]] = true
	}
	for _, m := range figureAttr.FindAllStringSubmatch(page, -1) {
		if !defined["figure:"+m[1]] {
			add("data-figure=%q is not registered with Book.figure in figures.js", m[1])
		}
	}
	for _, m := range drawAttr.FindAllStringSubmatch(page, -1) {
		if !defined["draw:"+m[1]] {
			add("data-draw=%q is not registered with Book.draw in figures.js", m[1])
		}
	}
	// Concepts: every marked term has an entry in guides/glossary.js, and the
	// page loads the glossary and lists the terms it uses.
	gloss, err := os.ReadFile(filepath.Join(root, "guides", "glossary.js"))
	if err != nil {
		add("guides/glossary.js: %v", err)
	}
	terms := map[string]bool{}
	for _, m := range termDef.FindAllStringSubmatch(string(gloss), -1) {
		terms[m[1]] = true
	}
	for _, m := range termAttr.FindAllStringSubmatch(page, -1) {
		if !terms[m[1]] {
			add("data-term=%q has no entry in guides/glossary.js", m[1])
		}
	}
	if !strings.Contains(string(pageBytes), `<script src="../glossary.js"></script>`) {
		add(`index.html must load <script src="../glossary.js"></script> after guide.js`)
	}
	if !strings.Contains(page, `<section id="glossary"`) || !strings.Contains(page, "data-glossary") {
		add(`index.html needs <section id="glossary"> holding a [data-glossary] element`)
	}
	// Go detours: each needs an id, for the list of detours and for links.
	for _, tag := range startTag.FindAllString(page, -1) {
		if strings.HasPrefix(tag, "<details") && strings.Contains(tag, `class="detour"`) && !detourID.MatchString(tag) {
			add(`a Go detour needs an id="detour-…": %s`, tag)
		}
	}
	// Every step stands on its own.
	t, err := newTrees(g)
	if err != nil {
		return append(problems, err.Error())
	}
	defer t.close()
	for _, step := range g.Steps {
		fmt.Println("  step", step)
		for _, p := range checkStep(t, step) {
			add("step %s: %s", step, p)
		}
	}
	if _, err := os.Stat(filepath.Join(g.Dir, "_detours", "go.mod")); err == nil {
		fmt.Println("  detours")
		for _, p := range checkDetours(t) {
			add("_detours: %s", p)
		}
	}
	return problems
}

// checkDetours checks the guide's standalone Go examples the way a step is
// checked: formatted, vetted, and every test passing.
func checkDetours(t *trees) []string {
	dir, err := t.detours()
	if err != nil {
		return []string{err.Error()}
	}
	var problems []string
	if out, err := command(dir, time.Minute, "gofmt", "-l", "."); err != nil || strings.TrimSpace(out) != "" {
		problems = append(problems, "gofmt -l reports:\n"+out)
	}
	if out, err := command(dir, 3*time.Minute, "go", "vet", "./..."); err != nil {
		return append(problems, "go vet ./... fails:\n"+out)
	}
	if out, err := command(dir, 5*time.Minute, "go", "test", "./..."); err != nil {
		problems = append(problems, "go test ./... fails:\n"+out)
	}
	return problems
}

// checkStep builds the tree after one step and runs the reader's checks on it.
func checkStep(t *trees, step string) []string {
	var problems []string
	add := func(format string, args ...any) { problems = append(problems, fmt.Sprintf(format, args...)) }
	dir, err := t.through(step, false)
	if err != nil {
		return []string{err.Error()}
	}
	if _, err := os.Stat(filepath.Join(dir, "go.mod")); err != nil {
		return []string{"the tree has no go.mod yet"}
	}
	if out, err := command(dir, time.Minute, "gofmt", "-l", "."); err != nil || strings.TrimSpace(out) != "" {
		add("gofmt -l reports:\n%s", out)
	}
	if out, err := command(dir, 3*time.Minute, "go", "vet", "./..."); err != nil {
		add("go vet ./... fails:\n%s", out)
		return problems
	}
	if out, err := command(dir, 10*time.Minute, "go", "test", "-race", "./..."); err != nil {
		add("go test -race ./... fails:\n%s", out)
	}
	gapDir := filepath.Join(t.g.Dir, "_steps", step, "_gaps")
	filepath.WalkDir(gapDir, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(p, ".go") {
			return nil
		}
		rel, _ := filepath.Rel(gapDir, p)
		problems = append(problems, checkGap(dir, rel, p)...)
		return nil
	})
	return problems
}

// checkGap verifies the promises a gap file makes: it matches the reference
// except in its TODO(you) bodies, it compiles, and its package's tests fail
// until the reader fills it in.
func checkGap(dir, rel, gapPath string) []string {
	var problems []string
	add := func(format string, args ...any) {
		problems = append(problems, fmt.Sprintf("gap %s: "+format, append([]any{filepath.ToSlash(rel)}, args...)...))
	}
	ref, err := os.ReadFile(filepath.Join(dir, rel))
	if err != nil {
		add("has no reference file at that path after this step")
		return problems
	}
	gap, _ := os.ReadFile(gapPath)
	_, n, diffs, err := splice(string(ref), string(gap))
	if err != nil {
		add("%v", err)
		return problems
	}
	if n == 0 {
		add("has no function whose doc comment says TODO(you)")
	}
	for _, d := range diffs {
		add("%s differs from the reference but is not a TODO(you) gap", d)
	}
	ov, _ := json.Marshal(map[string]any{"Replace": map[string]string{filepath.Join(dir, rel): gapPath}})
	ovPath := filepath.Join(filepath.Dir(dir), filepath.Base(dir)+"-overlay.json")
	if err := os.WriteFile(ovPath, ov, 0o644); err != nil {
		add("%v", err)
		return problems
	}
	defer os.Remove(ovPath)
	pkg := "./" + filepath.ToSlash(filepath.Dir(rel))
	if out, err := command(dir, 3*time.Minute, "go", "vet", "-overlay", ovPath, pkg); err != nil {
		add("does not compile or vet with the gaps empty:\n%s", out)
		return problems
	}
	if out, err := command(dir, 5*time.Minute, "go", "test", "-overlay", ovPath, pkg); err == nil {
		add("the tests of %s pass with the gaps still empty; they should fail until the reader fills them in", pkg)
	} else if !strings.Contains(out, "FAIL") {
		add("the tests of %s did not run:\n%s", pkg, out)
	}
	return problems
}

// splice returns the gap source with every TODO(you) function body replaced by
// the reference body and its import block replaced by the reference's. It also
// lists declarations, other than gaps and imports, whose text differs.
func splice(ref, ex string) (string, int, []string, error) {
	fset := token.NewFileSet()
	rf, err := parser.ParseFile(fset, "ref.go", ref, parser.ParseComments)
	if err != nil {
		return "", 0, nil, err
	}
	xf, err := parser.ParseFile(fset, "ex.go", ex, parser.ParseComments)
	if err != nil {
		return "", 0, nil, err
	}
	refText := map[string]string{}
	refBody := map[string]string{}
	var refImports string
	for _, d := range rf.Decls {
		if g, ok := d.(*ast.GenDecl); ok && g.Tok == token.IMPORT {
			refImports = slice(fset, ref, g.Pos(), g.End())
			continue
		}
		for _, k := range declKeys(d) {
			refText[k] = slice(fset, ref, declStart(d), d.End())
			if fd, ok := d.(*ast.FuncDecl); ok && fd.Body != nil {
				refBody[k] = slice(fset, ref, fd.Body.Pos(), fd.Body.End())
			}
		}
	}
	type edit struct {
		from, to int
		text     string
	}
	var edits []edit
	var diffs []string
	seen := map[string]bool{}
	gaps := 0
	for _, d := range xf.Decls {
		if g, ok := d.(*ast.GenDecl); ok && g.Tok == token.IMPORT {
			if refImports != "" {
				edits = append(edits, edit{fset.Position(g.Pos()).Offset, fset.Position(g.End()).Offset, refImports})
			}
			continue
		}
		fd, isFunc := d.(*ast.FuncDecl)
		gap := isFunc && fd.Doc != nil && strings.Contains(fd.Doc.Text(), "TODO(you)")
		for _, k := range declKeys(d) {
			seen[k] = true
			if gap {
				body, ok := refBody[k]
				if !ok {
					return "", 0, nil, fmt.Errorf("gap %s has no reference body", k)
				}
				edits = append(edits, edit{fset.Position(fd.Body.Pos()).Offset, fset.Position(fd.Body.End()).Offset, body})
				gaps++
			} else if refText[k] != slice(fset, ex, declStart(d), d.End()) {
				diffs = append(diffs, k)
			}
		}
	}
	for k := range refText {
		if !seen[k] {
			diffs = append(diffs, k+" (missing from the gap file)")
		}
	}
	sort.Strings(diffs)
	sort.Slice(edits, func(i, j int) bool { return edits[i].from > edits[j].from })
	out := ex
	for _, e := range edits {
		out = out[:e.from] + e.text + out[e.to:]
	}
	return out, gaps, diffs, nil
}

func slice(fset *token.FileSet, src string, from, to token.Pos) string {
	return src[fset.Position(from).Offset:fset.Position(to).Offset]
}

// checkLinks validates the relative links and #anchors in pages. Linked pages
// such as the specification are only read for their ids.
func checkLinks(root string, pages []string) []string {
	ids := map[string]map[string]bool{}
	idsOf := func(p string) map[string]bool {
		if m, ok := ids[p]; ok {
			return m
		}
		m := map[string]bool{}
		if b, err := os.ReadFile(p); err == nil {
			for _, x := range idAttr.FindAllStringSubmatch(stripScripts(string(b)), -1) {
				m[x[1]] = true
			}
		}
		ids[p] = m
		return m
	}
	link := regexp.MustCompile(`\s(?:href|src)="([^"]*)"`)
	var problems []string
	reported := map[string]bool{}
	report := func(msg string) {
		if !reported[msg] {
			reported[msg] = true
			problems = append(problems, msg)
		}
	}
	for _, p := range pages {
		b, err := os.ReadFile(p)
		if err != nil {
			report(fmt.Sprintf("%s: %v", p, err))
			continue
		}
		rel, _ := filepath.Rel(root, p)
		for _, m := range link.FindAllStringSubmatch(stripScripts(string(b)), -1) {
			target := html.UnescapeString(m[1])
			if target == "" || strings.Contains(target, "://") || strings.HasPrefix(target, "mailto:") || strings.HasPrefix(target, "javascript:") || strings.HasPrefix(target, "data:") {
				continue
			}
			path, frag, _ := strings.Cut(target, "#")
			file := p
			if path != "" {
				file = filepath.Join(filepath.Dir(p), filepath.FromSlash(path))
				if st, err := os.Stat(file); err != nil {
					report(fmt.Sprintf("%s: broken link %s", rel, target))
					continue
				} else if st.IsDir() {
					file = filepath.Join(file, "index.html")
				}
			}
			if frag != "" && strings.HasSuffix(file, ".html") && !idsOf(file)[frag] {
				report(fmt.Sprintf("%s: link %s points to a missing anchor", rel, target))
			}
		}
	}
	return problems
}
