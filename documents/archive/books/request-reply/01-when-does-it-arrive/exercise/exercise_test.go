package main

import (
	"slices"
	"testing"
	"time"
)

// These checks run your transmission and reserve, simplest first. Each
// failure says what most often causes it.

const ms1 = time.Millisecond

func TestUnlimitedBandwidthCostsOnlyPropagation(t *testing.T) {
	if got := transmission(1000, 0); got != 0 {
		t.Fatalf("transmission(1000 B, unlimited) = %v, want 0s. Bandwidth 0 means unlimited: return 0 before you divide.", got)
	}
	var d Direction
	h := d.reserve(0, 0, ms1)
	if h.Arrival != ms1 {
		t.Fatalf("reserve(now 0, tx 0, prop 1ms) arrives at %v, want 1ms. A packet arrives prop after its last byte goes onto the wire: Arrival = Finish + prop.", h.Arrival)
	}
}

func TestTransmissionTime(t *testing.T) {
	got := transmission(1000, 1_000_000)
	switch {
	case got == 1000:
		t.Fatalf("transmission(1000 B, 1,000,000 B/s) = 1µs, want 1ms. Did you divide 1,000 by 1,000,000 in microseconds? Multiply bytes by int64(time.Second), which is in nanoseconds, before dividing.")
	case got != ms1:
		t.Fatalf("transmission(1000 B, 1,000,000 B/s) = %v, want 1ms. The time is bytes × 1 s ÷ bytesPerSecond, and 1 s is int64(time.Second) nanoseconds.", got)
	}
	if got := transmission(1500, 1_000_000_000); got != 1500 {
		t.Fatalf("transmission(1500 B, 1,000,000,000 B/s) = %v, want 1.5µs.", got)
	}
}

func TestTransmissionRoundsUp(t *testing.T) {
	switch got := transmission(1, 3); got {
	case 333_333_334:
	case 333_333_333:
		t.Fatalf("transmission(1 B, 3 B/s) = 333,333,333 ns, want 333,333,334 ns. Integer division rounds down, but part of a nanosecond still occupies the wire. Add bytesPerSecond-1 before dividing.")
	default:
		t.Fatalf("transmission(1 B, 3 B/s) = %d ns, want 333,333,334 ns: one third of a second, rounded up.", got)
	}
	if got := transmission(1000, 1_000_000); got != ms1 {
		t.Fatalf("transmission(1000 B, 1,000,000 B/s) = %v, want exactly 1ms. A whole answer must stay whole: add bytesPerSecond-1, not bytesPerSecond.", got)
	}
}

func TestPacketArrivesAfterTransmissionAndPropagation(t *testing.T) {
	var d Direction
	h := d.reserve(0, ms1, 2*ms1)
	switch {
	case h.Arrival == 2*ms1:
		t.Fatalf("a 1 ms transmission with 2 ms propagation arrives at 2ms, want 3ms. You added only the propagation. The last byte has to go onto the wire first: Arrival = Start + tx + prop.")
	case h.Arrival == ms1:
		t.Fatalf("a 1 ms transmission with 2 ms propagation arrives at 1ms, want 3ms. You forgot the propagation: the last byte still has to cross the link.")
	case h != (hop{Sent: 0, Start: 0, Finish: ms1, Arrival: 3 * ms1}):
		t.Fatalf("reserve(0, 1ms, 2ms) = %+v, want {Sent:0s Start:0s Finish:1ms Arrival:3ms}. Fill in every field.", h)
	}
}

func TestSecondPacketWaitsForTheTransmitter(t *testing.T) {
	var d Direction
	d.reserve(0, ms1, 2*ms1)
	h := d.reserve(0, ms1, 2*ms1)
	switch {
	case h.Start == 0:
		t.Fatalf("two packets sent at 0 ms both started at 0 ms. One transmitter sends one packet at a time: start at max(now, d.availableAt), then set d.availableAt to the finish.")
	case h.Start == 3*ms1:
		t.Fatalf("the second packet started at 3ms, when the first arrived, want 1ms. Set d.availableAt to the transmission finish, not the arrival: propagation does not occupy the transmitter.")
	case h.Start != ms1 || h.Arrival != 4*ms1:
		t.Fatalf("the second packet = %+v, want Start 1ms and Arrival 4ms.", h)
	}
}

func TestIdleTransmitterStartsAtSendTime(t *testing.T) {
	var d Direction
	d.reserve(0, ms1, 2*ms1)
	h := d.reserve(10*ms1, ms1, 2*ms1)
	switch {
	case h.Start == ms1:
		t.Fatalf("a packet sent at 10ms started at 1ms, before it existed. Start at max(now, d.availableAt), not at d.availableAt alone.")
	case h.Start != 10*ms1 || h.Arrival != 13*ms1 || h.Sent != 10*ms1:
		t.Fatalf("a packet sent at 10ms to an idle transmitter = %+v, want Sent 10ms, Start 10ms, Arrival 13ms.", h)
	}
}

// The specification's example: m1 and m2 leave A, m3 leaves B, all at 0 ms.
func TestEachDirectionHasItsOwnTransmitter(t *testing.T) {
	var got []time.Duration
	for _, r := range contention(2*ms1, 1_000_000, 1000) {
		got = append(got, r.Arrival)
	}
	if want := []time.Duration{3 * ms1, 4 * ms1, 3 * ms1}; !slices.Equal(got, want) {
		t.Fatalf("contention arrivals %v, want %v. m3 travels B→A on its own transmitter, so it does not wait for m1 or m2.", got, want)
	}
}

// E1 from end to end, with your reservation inside send.
func TestE1EchoTakesFourMilliseconds(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("E1 crashed: %v. A packet must never arrive before it was sent: make sure reserve never returns an Arrival earlier than now.", r)
		}
	}()
	w := pair(ms1, 0)
	w.request("A", "B", "echo", map[string]string{"text": "hello"})
	w.run()
	if !slices.Equal(w.latencies, []time.Duration{4 * ms1}) {
		t.Fatalf("E1 settled with latencies %v, want [4ms]: 1 ms across, 1 ms at B, 1 ms back, 1 ms at A.", w.latencies)
	}
}
