package server

import (
	"net"
	"net/url"
)

// hostGate decides which Host and Origin values a request may carry.
//
// On loopback the rule is strict equality with the configured authority, which
// is what the original single-user server did. Once the server listens on a
// network address the browser legitimately sends the machine's real address or
// a configured name, so equality is replaced by an allow-list built at
// startup: loopback forms, every local interface address, and an explicitly
// configured public name.
//
// The allow-list is also what stops DNS rebinding: an attacker's domain that
// resolves to this machine is not on the list, so its requests are refused
// even though the socket accepts them.
type hostGate struct {
	allowed   map[string]bool
	devOrigin string
}

func newHostGate(authority, devOrigin string, extra ...string) *hostGate {
	allowed := map[string]bool{authority: true}
	for _, name := range extra {
		if name != "" {
			allowed[name] = true
		}
	}
	return &hostGate{allowed: allowed, devOrigin: devOrigin}
}

// withLocalAddresses adds the loopback and interface forms of port so a client
// may reach the service by any address the machine actually owns.
func (g *hostGate) withLocalAddresses(port string) *hostGate {
	for _, host := range []string{"127.0.0.1", "localhost", "::1"} {
		g.allowed[net.JoinHostPort(host, port)] = true
	}
	if addresses, err := net.InterfaceAddrs(); err == nil {
		for _, address := range addresses {
			network, ok := address.(*net.IPNet)
			if !ok || network.IP.IsLoopback() {
				continue
			}
			if ip4 := network.IP.To4(); ip4 != nil {
				g.allowed[net.JoinHostPort(ip4.String(), port)] = true
			} else if ip6 := network.IP.To16(); ip6 != nil {
				g.allowed[net.JoinHostPort(ip6.String(), port)] = true
			}
		}
	}
	return g
}

// hostOK reports whether a request's Host header is one we serve.
func (g *hostGate) hostOK(host string) bool {
	return g.allowed[host]
}

// originOK reports whether a cross-origin request may proceed. An empty origin
// is allowed here; callers that need CSRF protection reject it separately.
func (g *hostGate) originOK(origin string) bool {
	if origin == "" || origin == "null" {
		return true
	}
	if g.devOrigin != "" && origin == g.devOrigin {
		return true
	}
	parsed, err := url.Parse(origin)
	if err != nil || parsed.Scheme != "http" && parsed.Scheme != "https" {
		return false
	}
	return g.allowed[parsed.Host]
}

// mutating reports whether a method changes state, and therefore needs an
// Origin when the deployment is protected by a session cookie.
func mutating(method string) bool {
	switch method {
	case "GET", "HEAD", "OPTIONS":
		return false
	}
	return true
}
