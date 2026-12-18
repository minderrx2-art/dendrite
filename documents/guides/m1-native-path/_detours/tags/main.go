package main

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// Duration must be written with a unit, as in a project file.
type Duration time.Duration

// UnmarshalJSON is found by the decoder because Duration has it: nothing
// registers it. It sees the raw text of the value, quotes included.
func (d *Duration) UnmarshalJSON(b []byte) error {
	t, err := time.ParseDuration(strings.Trim(string(b), `"`))
	if err != nil {
		return fmt.Errorf("duration %s needs a unit", b)
	}
	*d = Duration(t)
	return nil
}

// Link's tags give each field its name in the file.
type Link struct {
	ID      string   `json:"id"`
	Latency Duration `json:"latency"`
	Cores   *int     `json:"cores"` // nil: not written
}

func decode(src string, strict bool) {
	var l Link
	dec := json.NewDecoder(strings.NewReader(src))
	if strict {
		dec.DisallowUnknownFields()
	}
	err := dec.Decode(&l)
	cores := "not written"
	if l.Cores != nil {
		cores = fmt.Sprint(*l.Cores)
	}
	fmt.Printf("%-38s latency=%v cores=%s err=%v\n",
		src, time.Duration(l.Latency), cores, err)
}

func main() {
	decode(`{"id":"ab","latency":"3ms"}`, false)
	decode(`{"id":"ab","latncy":"3ms"}`, false)
	decode(`{"id":"ab","latncy":"3ms"}`, true)
	decode(`{"id":"ab","latency":"3"}`, true)
	decode(`{"id":"ab","latency":"3ms","cores":0}`, true)
}
