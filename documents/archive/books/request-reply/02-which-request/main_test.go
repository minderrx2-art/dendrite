package main

import (
	"strings"
	"testing"
	"time"
)

const msec = time.Millisecond

// run plays the lesson's scenario: A asks B (slow) and C (fast) at 0 ms.
func run(cost time.Duration, drop string) *World {
	w := newWorld(cost, 20*msec)
	if drop != "" {
		w.drop[drop] = true
	}
	w.request("A", "B", "slow")
	w.request("A", "C", "fast")
	w.run()
	return w
}

func expect(t *testing.T, w *World, id, status string, after time.Duration) {
	t.Helper()
	c := w.calls[id]
	if c.Status != status || c.Ended-c.Sent != after {
		t.Errorf("%s %s after %s, want %s after %s", id, c.Status, ms(c.Ended-c.Sent), status, ms(after))
	}
}

func TestRepliesSettleTheCallsTheyName(t *testing.T) {
	w := run(5*msec, "")
	expect(t, w, "m2", succeeded, 4*msec) // C's answer comes back first
	expect(t, w, "m1", succeeded, 8*msec)
}

// A lost request and a lost reply look the same from A: silence, then the
// timeout. Only B's log shows that B did the work.
func TestLostRequestAndLostReplyLookAlikeToA(t *testing.T) {
	for _, drop := range []string{"m1", "m4"} {
		w := run(5*msec, drop)
		expect(t, w, "m1", timedOut, 20*msec)
		var gaveUp int
		for _, l := range w.lines {
			if strings.Contains(l.text, "gives up on m1") {
				gaveUp++
			}
		}
		if gaveUp != 1 {
			t.Errorf("drop %s: A gave up on m1 %d times, want exactly once", drop, gaveUp)
		}
	}
}

func TestLateReplySettlesNothing(t *testing.T) {
	w := run(25*msec, "")
	expect(t, w, "m1", timedOut, 20*msec)
	if w.strays["late"] != 1 {
		t.Errorf("late replies = %d, want 1", w.strays["late"])
	}
}

// B's answer finishes at A at exactly 20 ms. The timeout is in an earlier
// phase, so it wins; one millisecond less work and the reply wins.
func TestTimeoutWinsATieAtTheDeadline(t *testing.T) {
	expect(t, run(17*msec, ""), "m1", timedOut, 20*msec)
	expect(t, run(16*msec, ""), "m1", succeeded, 19*msec)
}
