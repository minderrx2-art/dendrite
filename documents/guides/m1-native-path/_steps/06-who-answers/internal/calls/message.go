// Package calls numbers the messages of a run and keeps its calls: every
// request that waits for an answer, until a reply, a failure or a deadline
// ends it. It knows nothing about links or cores. Services hand it the
// requests they make and the answers they receive, and it decides which
// call each answer ends.
package calls

import "strconv"

// Kind says what a message is for.
type Kind uint8

const (
	Request Kind = iota + 1 // asks for something, and starts a call
	Reply                   // answers a request
	Failure                 // answers a request with an error
)

func (k Kind) String() string {
	switch k {
	case Request:
		return "request"
	case Reply:
		return "reply"
	case Failure:
		return "failure"
	}
	return "Kind(" + strconv.Itoa(int(k)) + ")"
}

// Message is the envelope one service sends another. It is a value: once
// made, nobody changes it, and every copy says the same thing.
type Message struct {
	ID          string // "m1": unique in the run, numbered in the order made
	Trace       string // "t1": the journey this message belongs to
	Parent      string // the message that caused this one, if any
	Correlation string // for a reply or failure: the request it answers
	From, To    string
	Kind        Kind
	Op          string // the operation asked for, such as "echo"
	Payload     string // the body, such as {"text":"hello"}
	Error       string // for a failure: why
}
