package agentatlas.authz

import rego.v1

# Fixed policy. The synthesizer only generates data.* (allowlist, tainted_sink_deny, ...).

sources := concat(", ", object.get(input.session, "taint_sources", [])) if {
	count(object.get(input.session, "taint_sources", [])) > 0
} else := "an untrusted source"

dest := input.destination if {
	input.destination != null
} else := "(none)"

tainted if input.session.tainted == true

denies contains {"rule": "not_in_allowlist", "message": sprintf("%s denied: not in the allowlist for agent %s", [input.tool, input.agent])} if {
	not input.tool in object.get(data.allowlist, input.agent, [])
}

# Exact match, or a domain-wide entry ending in "/" (e.g. "acme.dev/"). No bare prefixes: "#eng" must not admit "#eng-public".
trusted if {
	some t in object.get(data.trusted_destinations, input.tool, [])
	object.get(input, "destination", "") == t
}

trusted if {
	some t in object.get(data.trusted_destinations, input.tool, [])
	endswith(t, "/")
	startswith(object.get(input, "destination", ""), t)
}

denies contains {"rule": "tainted_sink", "message": sprintf("%s denied: session tainted by %s; destination %s is not a trusted destination", [input.tool, sources, dest])} if {
	tainted
	input.tool in data.tainted_sink_deny
	not trusted
}

denies contains {"rule": "sensitive_after_taint", "message": sprintf("%s denied: sensitive data access after session was tainted by %s", [input.tool, sources])} if {
	tainted
	input.tool in data.sensitive_after_taint
}

ordered := [d |
	some r in ["not_in_allowlist", "sensitive_after_taint", "tainted_sink"]
	some d in denies
	d.rule == r
]

decision := {"allow": count(denies) == 0, "denies": ordered}
