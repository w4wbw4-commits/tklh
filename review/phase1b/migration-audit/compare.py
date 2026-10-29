"""REVIEW-ONLY, read-only. Compares the live migration ledgers (snapshots taken
2026-10-29 with read-only catalog queries; no statement text or data) with
the repo migration files. Usage: python3 compare.py [repo_root]
Ledger snapshot queries:
  supabase: select version, md5(regexp_replace(array_to_string(statements,''), '[\\s;]', '', 'g'))
            from supabase_migrations.schema_migrations order by version
  drizzle : select id, created_at, hash from drizzle.__drizzle_migrations order by id
"""
import hashlib, json, os, re, glob, sys
HERE=os.path.dirname(os.path.abspath(__file__))
root=sys.argv[1] if len(sys.argv)>1 else os.path.abspath(os.path.join(HERE,"../../.."))
# --- drizzle: exact sha256 of file content, keyed by journal 'when'
led={}
for l in open(os.path.join(HERE, "drizzle_ledger_snapshot.txt")):
    i,w,h=l.split(); led[int(w)]=(int(i),h)
j=json.load(open(f"{root}/drizzle/migrations/meta/_journal.json"))
print("DRIZZLE journal entries:",len(j["entries"]),"ledger rows:",len(led))
jw=set()
for e in j["entries"]:
    w=e["when"]; jw.add(w)
    sql=open(f"{root}/drizzle/migrations/{e['tag']}.sql").read()
    fh=hashlib.sha256(sql.encode()).hexdigest()
    if w not in led: print(" FILE-ONLY (not in ledger):",e["tag"]); continue
    print(f"  {e['tag']:<52} ledger_id={led[w][0]:<3} hash={'MATCH' if led[w][1]==fh else 'DIFF'}")
for w,(i,h) in sorted(led.items(),key=lambda x:x[1][0]):
    if w not in jw: print(f" LEDGER-ONLY: id={i} when={w}")
on_disk=sorted(os.path.basename(p)[:-4] for p in glob.glob(f"{root}/drizzle/migrations/*.sql"))
print(" sql files on disk:",len(on_disk),"not in journal:",[t for t in on_disk if t not in {e['tag'] for e in j['entries']}])
# --- supabase: normalised md5 (strip whitespace and ;) vs file
sl=[l.split() for l in open(os.path.join(HERE, "supabase_ledger_snapshot.txt"))]
files=sorted(glob.glob(f"{root}/supabase/migrations/*.sql"))
fh={}
for p in files:
    n=os.path.basename(p); s=open(p).read()
    fh[n]=hashlib.md5(re.sub(r"[\s;]","",s).encode()).hexdigest()
byhash={}
for n,h in fh.items(): byhash.setdefault(h,[]).append(n)
print("\nSUPABASE ledger rows:",len(sl),"files:",len(files))
matched=set(); exact=0; skew=[]; nomatch=[]
for v,h in sl:
    if h in byhash:
        n=byhash[h][0]; matched.add(n); fv=n.split("_")[0]
        if fv==v: exact+=1
        else: skew.append((v,fv,int(fv)-int(v)))
    else: nomatch.append(v)
print(" ledger rows whose content matches a file:",len(sl)-len(nomatch),"(same version:",exact,", version skew:",len(skew),")")
print(" skew deltas (file-ledger, as HHMMSS-int diff):",sorted(set(d for _,_,d in skew)))
print(" ledger rows with NO matching file content:",nomatch)
print(" files with NO matching ledger content:",[n for n in fh if n not in matched])
