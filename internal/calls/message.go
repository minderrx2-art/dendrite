// Package calls numbers the messages of a run and keeps its calls: every
// request that waits for an answer, until a reply, a failure or a deadline
// ends it.
package calls

import "strconv"

// Kind says what a message is for.
type Kind uint8

const (
	Request Kind = iota + 1 // starts a call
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

// Message is the envelope one service sends another. Nobody changes it once
// it is made.
type Message struct {
	ID          string // "m1": numbered in the order made
	Trace       string // "t1": the journey this message belongs to
	Parent      string // the message that caused this one, if any
	Correlation string // for a reply or failure: the request it answers
	From, To    string
	Kind        Kind
	Op          string // the operation, such as "echo"
	Payload     string // such as {"text":"hello"}
	Error       string // for a failure: why
}
