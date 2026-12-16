// Command bookgen builds and checks the Dendrite learning books.
//
//	go run ./books/tools/bookgen build [target ...]   # regenerate generated.js and manifest.js
//	go run ./books/tools/bookgen check [target ...]   # links, listings, figures and exercises
//
// A target is a book (one-goroutine), one lesson of a book
// (request-reply/01-when-does-it-arrive) or examples, the exercises of book 1's chapter
// programs in books/simulation-engine/examples/*/. With no target, every book and examples.
//
// Run it from anywhere inside documents/, the module root. A book is a folder
// under books/ whose index.html has data-page="cover". A lesson is a folder
// named NN-slug inside a book. books/AUTHORING.md describes the markup that
// bookgen reads.
//
// build writes, for every lesson, generated.js with the lesson's Go sources,
// their declaration line ranges, the captured output of every data-run and
// data-cmd in the page, and the parsed JSON of every data-record. It also writes
// each book's manifest.js: the lesson list, section headings and search text.
//
// check fails if a generated.js is stale, a listing names a missing
// declaration, a figure or drawing is not registered, a relative link or
// #anchor is broken, or an exercise does not behave: it must compile, differ
// from main.go only in its TODO(you) functions, fail its tests as given, and
// pass them once the reference bodies from main.go are spliced in.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"html"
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
	if len(os.Args) < 2 || (os.Args[1] != "build" && os.Args[1] != "check") {
		fmt.Fprintln(os.Stderr, "usage: bookgen build|check [book ...]")
		os.Exit(2)
	}
	root, err := findRoot()
	if err != nil {
		fatal(err)
	}
	names, only, examples := parseTargets(os.Args[2:])
	var books []book
	if len(names) > 0 || len(os.Args) == 2 { // "bookgen check examples" names no book
		if books, err = findBooks(root, names, only); err != nil {
			fatal(err)
		}
	}
	switch os.Args[1] {
	case "build":
		for _, b := range books {
			if err := buildBook(root, b); err != nil {
				fatal(err)
			}
		}
	case "check":
		problems := check(root, books, examples, len(os.Args) == 2)
		for _, p := range problems {
			fmt.Println("✗", p)
		}
		if len(problems) > 0 {
			fmt.Printf("%d problem(s)\n", len(problems))
			os.Exit(1)
		}
		fmt.Println("✓ all checks passed")
	}
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "bookgen:", err)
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
			return "", errors.New("run bookgen inside documents/ (the dendrite.local/documents module)")
		}
		dir = parent
	}
}

type book struct {
	Dir     string
	Slug    string
	Lessons []string        // lesson folder names, NN-slug, in order
	Only    map[string]bool // when set, build and check only these lessons
}

// in reports whether lesson l is selected.
func (b book) in(l string) bool { return b.Only == nil || b.Only[l] }

var lessonName = regexp.MustCompile(`^\d\d-[a-z0-9-]+$`)

// parseTargets splits the command line into book names, lessons chosen per
// book, and whether book 1's examples were named.
func parseTargets(args []string) (names []string, only map[string]map[string]bool, examples bool) {
	only = map[string]map[string]bool{}
	for _, a := range args {
		a = strings.TrimPrefix(strings.Trim(filepath.ToSlash(a), "/"), "books/")
		if a == "examples" {
			examples = true
			continue
		}
		b, l, _ := strings.Cut(a, "/")
		if !slices.Contains(names, b) {
			names = append(names, b)
		}
		if l != "" {
			if only[b] == nil {
				only[b] = map[string]bool{}
			}
			only[b][l] = true
		}
	}
	return names, only, examples || len(args) == 0
}

func findBooks(root string, names []string, only map[string]map[string]bool) ([]book, error) {
	entries, err := os.ReadDir(filepath.Join(root, "books"))
	if err != nil {
		return nil, err
	}
	var out []book
	for _, e := range entries {
		if !e.IsDir() || (len(names) > 0 && !slices.Contains(names, e.Name())) {
			continue
		}
		dir := filepath.Join(root, "books", e.Name())
		cover, err := os.ReadFile(filepath.Join(dir, "index.html"))
		if err != nil || !bytes.Contains(cover, []byte(`data-page="cover"`)) {
			continue
		}
		b := book{Dir: dir, Slug: e.Name()}
		sub, _ := os.ReadDir(dir)
		for _, s := range sub {
			if s.IsDir() && lessonName.MatchString(s.Name()) {
				if _, err := os.Stat(filepath.Join(dir, s.Name(), "index.html")); err == nil {
					b.Lessons = append(b.Lessons, s.Name())
				}
			}
		}
		sort.Strings(b.Lessons)
		if sel := only[b.Slug]; sel != nil {
			b.Only = sel
			for l := range sel {
				if !slices.Contains(b.Lessons, l) {
					return nil, fmt.Errorf("%s has no lesson %s (a lesson needs an index.html)", b.Slug, l)
				}
			}
		}
		out = append(out, b)
	}
	if len(names) > 0 && len(out) != len(names) {
		return nil, fmt.Errorf("unknown book in %v", names)
	}
	return out, nil
}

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

// request is one data-run, data-cmd or data-record found in a lesson page.
type request struct {
	Kind     string // run, cmd or record
	Value    string
	Volatile bool
}

func (r request) key() string {
	if r.Kind == "record" {
		return r.Value
	}
	return r.Kind + ":" + r.Value
}

var (
	startTag = regexp.MustCompile(`<[a-zA-Z][^>]*>`)
	reqAttr  = regexp.MustCompile(`\sdata-(run|cmd|record)="([^"]*)"`)
)

func requests(page string) []request {
	seen := map[string]bool{}
	var out []request
	for _, tag := range startTag.FindAllString(stripScripts(page), -1) {
		vol := strings.Contains(tag, "data-volatile")
		for _, m := range reqAttr.FindAllStringSubmatch(tag, -1) {
			values := []string{html.UnescapeString(m[2])}
			if m[1] == "record" { // one attribute may list several runs, separated by ;
				values = strings.Split(values[0], ";")
			}
			for _, v := range values {
				r := request{Kind: m[1], Value: strings.TrimSpace(v), Volatile: vol}
				if !seen[r.key()] {
					seen[r.key()] = true
					out = append(out, r)
				}
			}
		}
	}
	return out
}

var scriptOrStyle = regexp.MustCompile(`(?s)<(script|style)\b.*?</(script|style)>`)

func stripScripts(page string) string { return scriptOrStyle.ReplaceAllString(page, "") }

// sources reads the lesson's Go files and its exercise's, keyed by path
// relative to the lesson folder.
func sources(lessonDir string) (map[string]string, error) {
	out := map[string]string{}
	for _, sub := range []string{"", "exercise"} {
		files, _ := filepath.Glob(filepath.Join(lessonDir, sub, "*.go"))
		for _, f := range files {
			b, err := os.ReadFile(f)
			if err != nil {
				return nil, err
			}
			out[filepath.ToSlash(filepath.Join(sub, filepath.Base(f)))] = string(b)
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

func buildBook(root string, b book) error {
	var lessons []lessonInfo
	var search []searchItem
	for _, l := range b.Lessons {
		dir := filepath.Join(b.Dir, l)
		if b.in(l) {
			fmt.Printf("· %s/%s\n", b.Slug, l)
			if err := buildLesson(root, dir); err != nil {
				return fmt.Errorf("%s/%s: %w", b.Slug, l, err)
			}
		}
		page, err := os.ReadFile(filepath.Join(dir, "index.html"))
		if err != nil {
			return err
		}
		info, items := describeLesson(l, string(page))
		lessons = append(lessons, info)
		search = append(search, items...)
	}
	cover, err := os.ReadFile(filepath.Join(b.Dir, "index.html"))
	if err != nil {
		return err
	}
	_, coverItems := describeLesson("", string(cover))
	search = append(search, coverItems...)
	attrs := bodyAttrs(string(cover))
	m := manifest{
		Book:    bookInfo{Slug: b.Slug, Number: attrs["data-book-number"], Title: attrs["data-book-title"], Short: attrs["data-book-short"]},
		Lessons: lessons,
		Search:  search,
	}
	if m.Book.Title == "" {
		return fmt.Errorf("%s/index.html: <body> needs data-book-title, data-book-short and data-book-number", b.Slug)
	}
	return writeJS(filepath.Join(b.Dir, "manifest.js"), "Book.setManifest", m)
}

func buildLesson(root, dir string) error {
	src, err := sources(dir)
	if err != nil {
		return err
	}
	g := generated{Hash: hashSources(src), Sources: src, Decls: map[string]map[string][2]int{}, Runs: map[string]run{}, Records: map[string]json.RawMessage{}}
	for name, text := range src {
		d, err := declRanges(name, text)
		if err != nil {
			return err
		}
		g.Decls[name] = d
	}
	page, err := os.ReadFile(filepath.Join(dir, "index.html"))
	if err != nil {
		return err
	}
	reqs := requests(string(page))
	var bin string
	if slices.ContainsFunc(reqs, func(r request) bool { return r.Kind != "cmd" }) {
		tmp, err := os.MkdirTemp("", "bookgen-")
		if err != nil {
			return err
		}
		defer os.RemoveAll(tmp)
		bin = filepath.Join(tmp, "lesson")
		if out, err := command(dir, 3*time.Minute, "go", "build", "-o", bin, "."); err != nil {
			return fmt.Errorf("go build: %v\n%s", err, out)
		}
	}
	for _, r := range reqs {
		switch r.Kind {
		case "run":
			out, code := runCapture(dir, bin, splitArgs(r.Value))
			g.Runs[r.key()] = run{Cmd: "go run ." + prefixSpace(r.Value), Out: sanitize(root, dir, out), Exit: code, Volatile: r.Volatile}
		case "cmd":
			args := splitArgs(r.Value)
			if len(args) == 0 || args[0] != "go" {
				return fmt.Errorf("data-cmd must start with go: %q", r.Value)
			}
			out, code := runCapture(dir, "go", args[1:])
			g.Runs[r.key()] = run{Cmd: r.Value, Out: sanitize(root, dir, out), Exit: code, Volatile: r.Volatile}
		case "record":
			out, code := runCapture(dir, bin, splitArgs(r.Value))
			if code != 0 {
				return fmt.Errorf("data-record %q exited %d:\n%s", r.Value, code, out)
			}
			raw, err := parseJSON(out)
			if err != nil {
				return fmt.Errorf("data-record %q: %v", r.Value, err)
			}
			g.Records[r.key()] = raw
		}
	}
	return writeJS(filepath.Join(dir, "generated.js"), "Book.setGenerated", g)
}

func prefixSpace(s string) string {
	if s == "" {
		return ""
	}
	return " " + s
}

// runCapture runs a program in dir and returns its interleaved stdout and
// stderr and its exit code.
func runCapture(dir, prog string, args []string) (string, int) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, prog, args...)
	cmd.Dir = dir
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
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	return string(out), err
}

// sanitize removes machine-specific paths from captured output, so pages
// never carry a user name or a temporary build directory.
func sanitize(root, dir, out string) string {
	out = strings.ReplaceAll(out, dir+string(filepath.Separator), "")
	out = strings.ReplaceAll(out, root, "…/documents")
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		out = strings.ReplaceAll(out, home, "~")
	}
	out = tempPath.ReplaceAllString(out, "$$WORK/")
	return out
}

var tempPath = regexp.MustCompile(`/(?:private/)?(?:var/folders|tmp)/[^\s:]*?/(?:go-build|bookgen-)[^\s/:]*/`)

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
	buf.WriteString("// Code generated by books/tools/bookgen; DO NOT EDIT.\n")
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

// ---------------------------------------------------------------- manifest.js

type manifest struct {
	Book    bookInfo     `json:"book"`
	Lessons []lessonInfo `json:"lessons"`
	Search  []searchItem `json:"search"`
}

type bookInfo struct {
	Slug   string `json:"slug"`
	Number string `json:"number"`
	Title  string `json:"title"`
	Short  string `json:"short"`
}

type lessonInfo struct {
	Slug  string      `json:"slug"`
	N     string      `json:"n"`
	Title string      `json:"title"`
	Q     string      `json:"q"`
	Sum   string      `json:"sum"`
	Sec   [][2]string `json:"sec"`
}

type searchItem struct {
	P  string `json:"p"`
	ID string `json:"id"`
	H  string `json:"h"`
	T  string `json:"t"`
}

var (
	sectionTag = regexp.MustCompile(`<section[^>]*class="chapter"[^>]*>`)
	h1Re       = regexp.MustCompile(`(?s)<h1[^>]*>(.*?)</h1>`)
	h2Re       = regexp.MustCompile(`(?s)<h2\s+id="([^"]+)"[^>]*>(.*?)</h2>`)
	blockRe    = regexp.MustCompile(`(?s)<(h1|h2|h3|p|li|td|th|figcaption|summary|blockquote)(\s[^>]*)?>(.*?)</(h1|h2|h3|p|li|td|th|figcaption|summary|blockquote)>`)
	tagRe      = regexp.MustCompile(`<[^>]+>`)
	spaceRe    = regexp.MustCompile(`\s+`)
	attrRe     = regexp.MustCompile(`\s(data-[a-z-]+|id|class)="([^"]*)"`)
	idAttr     = regexp.MustCompile(`\sid="([^"]+)"`)
)

func text(fragment string) string {
	return strings.TrimSpace(spaceRe.ReplaceAllString(html.UnescapeString(tagRe.ReplaceAllString(fragment, " ")), " "))
}

// fixSpacing removes the gaps that stripping inline tags leaves before punctuation.
func fixSpacing(s string) string {
	for _, p := range []string{" .", " ,", " ?", " !", " :", " ;", " )"} {
		s = strings.ReplaceAll(s, p, p[1:])
	}
	return strings.ReplaceAll(s, "( ", "(")
}

func attrs(tag string) map[string]string {
	out := map[string]string{}
	for _, m := range attrRe.FindAllStringSubmatch(tag, -1) {
		out[m[1]] = html.UnescapeString(m[2])
	}
	return out
}

func bodyAttrs(page string) map[string]string {
	tag := regexp.MustCompile(`<body[^>]*>`).FindString(page)
	return attrs(tag)
}

func describeLesson(slug, page string) (lessonInfo, []searchItem) {
	page = stripScripts(page)
	info := lessonInfo{Slug: slug, Sec: [][2]string{}}
	if slug != "" {
		info.N = slug[:2]
	}
	sec := attrs(sectionTag.FindString(page))
	info.Title, info.Sum = sec["data-title"], sec["data-summary"]
	if m := h1Re.FindStringSubmatch(page); m != nil {
		info.Q = fixSpacing(text(m[1]))
	}
	for _, m := range h2Re.FindAllStringSubmatch(page, -1) {
		info.Sec = append(info.Sec, [2]string{m[1], fixSpacing(text(m[2]))})
	}
	var items []searchItem
	curID, curH := "", ""
	if slug == "" {
		curH = "About this book"
	}
	for _, m := range blockRe.FindAllStringSubmatch(page, -1) {
		t := fixSpacing(text(m[3]))
		if m[1] == "h2" {
			if id := idAttr.FindStringSubmatch(m[0]); id != nil {
				curID, curH = id[1], t
			}
		}
		if t == "" {
			continue
		}
		items = append(items, searchItem{P: slug, ID: curID, H: curH, T: t})
	}
	return info, items
}

// ---------------------------------------------------------------- check

// check runs every check on the chosen books and lessons. Links are checked
// on the pages in scope: with no target, the library, book 1 and every book.
func check(root string, books []book, examples, everything bool) []string {
	var problems []string
	add := func(format string, args ...any) { problems = append(problems, fmt.Sprintf(format, args...)) }
	var pages []string
	if everything {
		// The library lives in books/, and book 1 in its own folder beside the others.
		pages = append(pages, filepath.Join(root, "books", "index.html"), filepath.Join(root, "books", "simulation-engine", "index.html"))
	}
	for _, b := range books {
		if _, err := os.Stat(filepath.Join(b.Dir, "manifest.js")); err != nil {
			add("%s: manifest.js missing: run bookgen build", b.Slug)
		}
		if b.Only == nil {
			pages = append(pages, filepath.Join(b.Dir, "index.html"))
		}
		for _, l := range b.Lessons {
			if !b.in(l) {
				continue
			}
			dir := filepath.Join(b.Dir, l)
			rel, _ := filepath.Rel(root, dir)
			for _, p := range checkLesson(root, dir) {
				add("%s: %s", rel, p)
			}
			pages = append(pages, filepath.Join(dir, "index.html"))
		}
	}
	if examples {
		dirs, _ := filepath.Glob(filepath.Join(root, "books", "simulation-engine", "examples", "*", "exercise"))
		for _, ex := range dirs {
			dir := filepath.Dir(ex)
			rel, _ := filepath.Rel(root, dir)
			for _, p := range checkExercise(root, dir) {
				add("%s: %s", rel, p)
			}
		}
	}
	for _, p := range checkLinks(root, pages) {
		add("%s", p)
	}
	return problems
}

var (
	declAttr   = regexp.MustCompile(`\sdata-decl="([^"]*)"`)
	srcAttr    = regexp.MustCompile(`\sdata-src="([^"]*)"`)
	figureAttr = regexp.MustCompile(`\sdata-figure="([^"]*)"`)
	drawAttr   = regexp.MustCompile(`\sdata-draw="([^"]*)"`)
	h2NoID     = regexp.MustCompile(`<h2(\s[^>]*)?>`)
	figureDef  = regexp.MustCompile(`Book\.figure\(\s*['"]([^'"]+)['"]`)
	drawDef    = regexp.MustCompile(`Book\.draw\(\s*['"]([^'"]+)['"]`)
	genHash    = regexp.MustCompile(`"hash": "([0-9a-f]+)"`)
)

func checkLesson(root, dir string) []string {
	var problems []string
	add := func(format string, args ...any) { problems = append(problems, fmt.Sprintf(format, args...)) }
	pageBytes, err := os.ReadFile(filepath.Join(dir, "index.html"))
	if err != nil {
		return []string{err.Error()}
	}
	page := stripScripts(string(pageBytes))
	if _, err := os.Stat(filepath.Join(dir, "main.go")); err != nil {
		add("no main.go")
	}
	if !strings.Contains(page, `data-page="lesson"`) {
		add(`index.html: <body> needs data-page="lesson"`)
	}
	for _, m := range h2NoID.FindAllStringSubmatch(page, -1) {
		if !strings.Contains(m[0], ` id="`) {
			add("index.html: every <h2> needs an id (%s)", m[0])
		}
	}
	// generated.js must be fresh and contain every request in the page.
	src, err := sources(dir)
	if err != nil {
		return append(problems, err.Error())
	}
	genBytes, err := os.ReadFile(filepath.Join(dir, "generated.js"))
	var gen generated
	if err != nil {
		add("generated.js missing: run bookgen build")
	} else {
		s := string(genBytes)
		if h := genHash.FindStringSubmatch(s); h == nil || h[1] != hashSources(src) {
			add("generated.js is stale: run bookgen build")
		}
		body := strings.TrimSuffix(strings.TrimSpace(s[strings.Index(s, "(")+1:]), ");")
		if err := json.Unmarshal([]byte(body), &gen); err != nil {
			add("generated.js does not parse: %v", err)
		}
		for _, r := range requests(page) {
			_, inRuns := gen.Runs[r.key()]
			_, inRecords := gen.Records[r.key()]
			if !inRuns && !inRecords {
				add("data-%s=%q has no captured output: run bookgen build", r.Kind, r.Value)
			}
		}
	}
	// Listings must name real files and declarations.
	decls := map[string]map[string][2]int{}
	for name, text := range src {
		d, err := declRanges(name, text)
		if err != nil {
			add("%s: %v", name, err)
			continue
		}
		decls[name] = d
	}
	for _, tag := range startTag.FindAllString(page, -1) {
		file := "main.go"
		if m := srcAttr.FindStringSubmatch(tag); m != nil {
			file = m[1]
			if _, ok := src[file]; !ok {
				add("listing names %s, which does not exist", file)
				continue
			}
		}
		if m := declAttr.FindStringSubmatch(tag); m != nil {
			for _, d := range strings.Split(m[1], ",") {
				key := normDecl(d)
				if _, ok := decls[file][key]; !ok {
					add("listing names %s in %s, which does not exist", key, file)
				}
			}
		}
	}
	// Figures and drawings must be registered in figures.js.
	figs, _ := os.ReadFile(filepath.Join(dir, "figures.js"))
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
	// The exercise.
	if _, err := os.Stat(filepath.Join(dir, "exercise")); err != nil {
		add("no exercise/ folder")
	} else {
		problems = append(problems, checkExercise(root, dir)...)
	}
	return problems
}

var declNorm = regexp.MustCompile(`^\(\*?([A-Za-z0-9_]+)\)\.`)

func normDecl(name string) string { return declNorm.ReplaceAllString(strings.TrimSpace(name), "$1.") }

// checkExercise verifies the four promises an exercise makes.
func checkExercise(root, dir string) []string {
	var problems []string
	add := func(format string, args ...any) {
		problems = append(problems, fmt.Sprintf("exercise: "+format, args...))
	}
	exDir := filepath.Join(dir, "exercise")
	rel, _ := filepath.Rel(root, exDir)
	pkg := "./" + filepath.ToSlash(rel)
	if out, err := command(root, 3*time.Minute, "go", "vet", pkg); err != nil {
		add("does not compile or vet:\n%s", out)
		return problems
	}
	files, _ := filepath.Glob(filepath.Join(exDir, "*.go"))
	overlay := map[string]string{}
	tmp, err := os.MkdirTemp("", "bookgen-overlay-")
	if err != nil {
		return append(problems, err.Error())
	}
	defer os.RemoveAll(tmp)
	gaps := 0
	race := false
	for _, f := range files {
		exSrc, _ := os.ReadFile(f)
		if strings.HasSuffix(f, "_test.go") {
			race = race || bytes.Contains(exSrc, []byte("//bookgen:race"))
			continue
		}
		refSrc, err := os.ReadFile(filepath.Join(dir, filepath.Base(f)))
		if err != nil {
			add("%s has no counterpart in the lesson folder", filepath.Base(f))
			continue
		}
		spliced, n, diffs, err := splice(string(refSrc), string(exSrc))
		if err != nil {
			add("%s: %v", filepath.Base(f), err)
			continue
		}
		for _, d := range diffs {
			add("%s: %s differs from the lesson's main program but is not a TODO(you) gap", filepath.Base(f), d)
		}
		gaps += n
		if n > 0 {
			p := filepath.Join(tmp, filepath.Base(f))
			if err := os.WriteFile(p, []byte(spliced), 0o644); err != nil {
				return append(problems, err.Error())
			}
			overlay[f] = p
		}
	}
	if gaps == 0 {
		add("has no function whose doc comment says TODO(you)")
		return problems
	}
	testArgs := []string{"test", "-count=1"}
	if race {
		testArgs = append(testArgs, "-race")
	}
	if out, err := command(root, 5*time.Minute, "go", append(testArgs, pkg)...); err == nil {
		add("tests pass with the gaps still empty; they should fail until the reader fills them in")
	} else if !strings.Contains(out, "FAIL") {
		add("tests did not run:\n%s", out)
	}
	ov, _ := json.Marshal(map[string]any{"Replace": overlay})
	ovPath := filepath.Join(tmp, "overlay.json")
	if err := os.WriteFile(ovPath, ov, 0o644); err != nil {
		return append(problems, err.Error())
	}
	if out, err := command(root, 5*time.Minute, "go", append(testArgs, "-overlay", ovPath, pkg)...); err != nil {
		add("tests fail even with the reference solution spliced in:\n%s", out)
	}
	return problems
}

// splice returns the exercise source with every TODO(you) function body
// replaced by the reference body and its import block replaced by the
// reference's. It also lists declarations, other than gaps and imports, whose
// text differs between the two files.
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
					return "", 0, nil, fmt.Errorf("gap %s has no reference body in the lesson's file", k)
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
			diffs = append(diffs, k+" (missing from the exercise)")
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
// such as the specification, dendrite.html, are only read for their ids.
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
