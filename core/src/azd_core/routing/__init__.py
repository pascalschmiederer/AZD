"""Routing analysis: hops, last hop, router usage, path and parent.

Everything is passive: AZD reads what the collector stored and sends nothing. Pure
rules live in :mod:`.chains`, :mod:`.precedence`, :mod:`.usage` and :mod:`.history`;
:mod:`.state` keeps the last known route and the parent history across restarts and
:mod:`.service` reads the storage and serves the API commands (docs/API.md, "Routing analysis").
"""
