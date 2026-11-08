import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *
R = pathlib.Path(__file__).resolve().parents[1]
C = [REPO/"review/phase2/migrations/018_booking_lifecycle.sql", REPO/"review/phase3/migrations/019_security_hardening.sql",
     REPO/"review/phase4/migrations/020_audit_trail.sql", REPO/"review/phase6/migrations/021_rls_read_performance.sql"]
C += sorted((R/"migrations").glob("02*.sql"))
build("rem_apply", extra=C)
print("applied", [c.name for c in C])
