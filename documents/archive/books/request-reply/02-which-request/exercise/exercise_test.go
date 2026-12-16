package main

import (
	"fmt"
	"testing"
	"time"
)

// The checks run from the simplest to the subtlest. Fix the first failure
// first: later checks build on earlier ones.

const msec = time.Millisecond

// twoCalls is A with two calls in flight: m1 to B and m2 to C, both sent at
// 0 ms with a 20 ms deadline. Nothing has run yet.
func twoCalls() (*World, *Call, *Call) {
	w := newWorld(5*msec, 20*msec)
	return w, w.request("A", "B", "slow"), w.request("A", "C", "fast")
}

func reply(from, correlation, id string) Message {
	return Message{ID: id, Trace: "t?", Kind: "reply", From: from, To: "A", Correlation: correlation}
}

// at runs f at virtual time t and turns a crash into a readable failure.
func at(t *testing.T, w *World, now time.Duration, what string, f func()) {
	t.Helper()
	w.now = now
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("%s crashed at %s: %v", what, ms(now), r)
		}
	}()
	f()
}

func state(c *Call) string { return fmt.Sprintf("%s (ended at %s)", c.Status, ms(c.Ended)) }

// needs stops a check whose starting point depends on an earlier check.
func needs(t *testing.T, c *Call, status, earlier string) {
	t.Helper()
	if c.Status != status {
		t.Fatalf("%s is %s where it should be %s: make %s pass first", c.ID, c.Status, status, earlier)
	}
}

func TestReplySettlesItsCall(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 8*msec, "settle", func() { w.settle(reply("B", "m1", "m4")) })
	if m1.Status != succeeded {
		t.Fatalf("m1 is %s after B's reply for m1; settle should set its Status to succeeded", m1.Status)
	}
	if m1.Ended != 8*msec {
		t.Fatalf("m1 ended at %s, want 8 ms: set c.Ended to w.now", ms(m1.Ended))
	}
}

func TestRepliesCanComeBackInAnyOrder(t *testing.T) {
	w, m1, m2 := twoCalls()
	at(t, w, 4*msec, "settle", func() { w.settle(reply("C", "m2", "m3")) })
	if m1.Status != pending {
		t.Fatalf("C's reply for m2 changed m1 to %s. Look the call up by reply.Correlation, not by the order the requests were sent", m1.Status)
	}
	if m2.Status != succeeded {
		t.Fatalf("m2 is %s after C's reply for m2, want succeeded", m2.Status)
	}
}

func TestTimerEndsAPendingCall(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 20*msec, "expire", func() { w.expire("m1") })
	if m1.Status != timedOut || m1.Ended != 20*msec {
		t.Fatalf("after its timer, m1 is %s, want timed out at 20 ms", state(m1))
	}
}

func TestTimerAfterTheReplyChangesNothing(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 8*msec, "settle", func() { w.settle(reply("B", "m1", "m4")) })
	needs(t, m1, succeeded, "TestReplySettlesItsCall")
	at(t, w, 20*msec, "expire", func() { w.expire("m1") })
	if m1.Status != succeeded || m1.Ended != 8*msec {
		t.Fatalf("m1 succeeded at 8 ms, but after its stale timer it is %s. Only a pending call can time out", state(m1))
	}
}

func TestReplyAfterTheTimeoutIsLate(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 20*msec, "expire", func() { w.expire("m1") })
	needs(t, m1, timedOut, "TestTimerEndsAPendingCall")
	at(t, w, 28*msec, "settle", func() { w.settle(reply("B", "m1", "m4")) })
	if m1.Status != timedOut || m1.Ended != 20*msec {
		t.Fatalf("m1 timed out at 20 ms, but after a reply at 28 ms it is %s. Only one transition wins", state(m1))
	}
	if w.strays["late"] != 1 {
		t.Fatalf(`late replies = %d, want 1: record it with w.stray(reply, "late")`, w.strays["late"])
	}
}

func TestSecondReplyIsADuplicate(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 8*msec, "settle", func() { w.settle(reply("B", "m1", "m4")) })
	needs(t, m1, succeeded, "TestReplySettlesItsCall")
	at(t, w, 9*msec, "settle", func() { w.settle(reply("B", "m1", "m5")) })
	if m1.Ended != 8*msec {
		t.Fatalf("a second reply moved m1's end from 8 ms to %s; a settled call keeps its first outcome", ms(m1.Ended))
	}
	if w.strays["duplicate"] != 1 {
		t.Fatalf(`duplicate replies = %d, want 1: record it with w.stray(reply, "duplicate")`, w.strays["duplicate"])
	}
}

func TestRepliesThatMatchNoCallAreOrphans(t *testing.T) {
	w, m1, _ := twoCalls()
	at(t, w, 5*msec, "settle of a reply for m9, a call that does not exist", func() { w.settle(reply("B", "m9", "m7")) })
	at(t, w, 6*msec, "settle", func() { w.settle(reply("C", "m1", "m8")) })
	if m1.Status != pending {
		t.Fatalf("C's reply settled m1, which went to B. A correlation alone does not let a service end someone else's call: check reply.From against c.Target")
	}
	if w.strays["orphan"] != 2 {
		t.Fatalf(`orphan replies = %d, want 2 (one for m9, one from C for m1): record each with w.stray(reply, "orphan")`, w.strays["orphan"])
	}
}

// The whole program: B's answer finishes at A at exactly 20 ms, the deadline.
func TestTimeoutWinsATieAtTheDeadline(t *testing.T) {
	w := newWorld(17*msec, 20*msec)
	m1, m2 := w.request("A", "B", "slow"), w.request("A", "C", "fast")
	at(t, w, 0, "the run", w.run)
	if m2.Status != succeeded || m2.Ended != 4*msec {
		t.Fatalf("m2 is %s, want succeeded at 4 ms", state(m2))
	}
	if m1.Status != timedOut || m1.Ended != 20*msec {
		t.Fatalf("m1 is %s, want timed out at 20 ms. At the same instant the timeout runs first (phase 2), so the reply that finishes at 20 ms must find the call already over", state(m1))
	}
	if w.strays["late"] != 1 {
		t.Fatalf("late replies = %d, want 1: B's answer finished at the deadline, after the timeout", w.strays["late"])
	}
}
