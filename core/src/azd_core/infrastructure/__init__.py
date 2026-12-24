"""Coordinator, infrastructure and self-diagnosis.

Submodules: ``settings`` (thresholds), ``rules`` (pure detection functions),
``monitor`` (state per instance, events, correlation, stabilisation), ``coordinator``
(``bridge/info``, ``bridge/health``, ``health_check``, ``coordinator_check``), ``medium``
(storage medium of the database) and ``commands`` (API). Kept free of imports here so
that the profile validation can import ``settings`` without a cycle.
"""
