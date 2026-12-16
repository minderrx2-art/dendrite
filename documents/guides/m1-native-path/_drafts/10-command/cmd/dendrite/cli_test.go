package main

import (
	"bytes"
	"strings"
	"testing"
)

// TestExitCodes runs the CLI as a script would and checks only what a script
// sees: the exit code, and which stream the words went to.
func TestExitCodes(t *testing.T) {
	cases := []struct {
		args []string
		code int
	}{
		{nil, exitUsage},
		{[]string{"launch", "pair"}, exitUsage},
		{[]string{"validate"}, exitUsage},
		{[]string{"run", "pair", "other"}, exitUsage},
		{[]string{"run", "pair", "--json"}, exitUsage}, // only test reports JSON
		{[]string{"test", "--verbose", "pair"}, exitUsage},
		{[]string{"help"}, exitOK},
		{[]string{"test", "pair", "--json"}, exitInfra}, // valid, but not built yet
	}
	for _, c := range cases {
		var stdout, stderr bytes.Buffer
		got := cli(c.args, &stdout, &stderr)
		if got != c.code {
			t.Errorf("dendrite %s: exit %d, want %d", strings.Join(c.args, " "), got, c.code)
		}
		if got != exitOK && (stdout.Len() > 0 || stderr.Len() == 0) {
			t.Errorf("dendrite %s: a failure must explain itself on stderr and leave stdout empty", strings.Join(c.args, " "))
		}
	}
}
