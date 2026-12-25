"""Import JU's supplied 2025 BE Mechanical Engineering curriculum.
Usage: python scripts/import-ju-mechanical.py path/to/syllabus.pdf
The overview tables (pages 3–6) are authoritative for credits, course codes,
and semester order. Detailed syllabus rows supply checkpoints. The three
listed-but-unspecified papers have no invented topics.
"""
import collections
import importlib.util
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("university_import", HERE / "import-university-syllabi.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
UNIVERSITY = "Jadavpur University"
REGULATION = "2025"
STREAM = "Mechanical Engineering"
GROUPS = {"226": "Professional Elective I", "315": "Professional Elective II",
          "316": "Professional Elective III", "326": "Professional Elective IV",
          "412": "Professional Elective V", "413": "Professional Elective VI"}
OPTIONS = {"226": 12, "315": 10, "316": 10, "326": 13, "412": 13, "413": 14}
CODE = re.compile(r"^\s*Course Code\s*:\s*(ME/[^\n]+?)\s{2,}Course Name\s*:\s*([^\n]+)", re.M | re.I)
START = re.compile(r"^\s*Course\s+content\s*/\s*Syllabus\s*:?.*$", re.M | re.I)
STOP = re.compile(r"^\s*(?:Content delivery method|Text\s*/\s*Reference|Text Books|Reference Book|Course Outcomes|After completion of the course|Recommended Books|Rest/Reference)\b.*$", re.M | re.I)
HOURS = re.compile(r"\s{2,}(?:\[?\s*\d+(?:\.\d+)?\s*[LTP]?(?:\s*\+\s*\d+(?:\.\d+)?\s*[LTP]?)*\s*\]?|Contact|Hours)\s*$", re.I)
ITEM = re.compile(r"^(?:[•▪●]|\(?\d{1,2}[.)]|\(?[ivx]{1,4}[.)]|\([a-z]\)|[a-z][.)]|Exp\.?\s*\d+\.?\s*)\s*", re.I)
SECTION = re.compile(r"^(?:Part\s+[A-Z]\s*:\s*.+|(?:Theory|Practical[s]?|Sessional|(?:[A-Za-z ]{1,55} )?Lab(?:oratory)?\.?|List of experiments|Lesson plan|Course content)\s*[:–-])$", re.I)
MODULE = re.compile(r"^(Module\s+[IVX\d]+)\s*[:.\-–]\s*(.*)$", re.I)

def tail(code):
    return re.search(r"\d{3}[A-Z]?$", code)[0]

def semester(code):
    t = tail(code)
    return (int(t[0])-1)*2+int(t[1])

def split_topic(text):
    """Keep meaningful clauses intact; never put isolated hour counts into topics."""
    text = re.sub(r"\[\s*\d+\s*[LT](?:\s*\+\s*\d+\s*[LT])*\s*\]", "", text, flags=re.I)
    text = base.norm(text).strip(" ;")
    text = text.replace("\uf02d", "-").replace("\uf0b7", "•")
    if not text or re.fullmatch(r"[\s\d.+\[\]LT\-]+", text): return []
    # Avoid breaking on decimal points, initials, or abbreviations. Split study-sized clauses.
    chunks = re.split(r";\s*|(?<=[a-z]{2}\.)\s+(?=[A-Z][a-z])", text)
    result = []
    for chunk in chunks:
        chunk = chunk.strip(" ;")
        while len(chunk) > 235:
            cut = max(chunk.rfind(sep, 50, 235)+len(sep) for sep in (", ", " — ", " – ", ": "))
            if cut < 50: cut = chunk.rfind(" ", 50, 235)
            if cut < 50: cut = 235
            result.append(chunk[:cut].strip(" ,;")); chunk = chunk[cut:].strip(" ,;")
        if chunk: result.append(chunk)
    return result

def modules_from_rows(raw, kind):
    """Preserve named source parts/modules and group unnumbered topics in order."""
    sections = []
    name = "Practical work" if kind.startswith("Sessional") else "Syllabus"
    part = ""
    topics = []
    para = []
    def flush():
        nonlocal para
        if para: topics.extend(split_topic(" ".join(para)))
        para = []
    def finish():
        nonlocal topics
        flush()
        clean = list(dict.fromkeys(t for t in topics if t))
        if clean:
            for i in range(0, len(clean), 12):
                sections.append((name if len(clean)<=12 else f"{name} · Part {i//12+1}", clean[i:i+12]))
        topics = []
    def start(n):
        nonlocal name
        finish()
        name = n[:180]
    for line in raw.splitlines():
        # The rightmost column contains contact hours, not academic content.
        if re.fullmatch(r"\s*(?:Contact\s*|Hours\s*|\d+(?:\s*\+\s*\d+)*|\[?\d+\s*[LT](?:\s*\+\s*\d+\s*[LT])?\]?)\s*", line, re.I): continue
        hours = HOURS.search(line)
        x = HOURS.sub("", line).strip()
        x = re.sub(r"\s{2,}Contact\s+Hours\s*/?\s*Week.*$", "", x, flags=re.I).strip()
        if not x:
            flush()
            continue
        if x.lower() in ("hours","contact","syllabus","course content:"): continue
        if re.match(r"^Part\s+[A-Z]\s*:", x, re.I):
            part = x.rstrip(":"); start(part); continue
        mod = MODULE.match(x)
        if mod:
            label, rest = mod.groups()
            if ":" in rest:
                head, content = rest.split(":", 1)
            else: head, content = rest, ""
            if len(head)>100: head,content=label,rest
            start((part+" · " if part else "")+label+" — "+head.strip())
            if content.strip(): para=[content.strip()]
            elif head: para=[head]
            continue
        if SECTION.match(x):
            h=x.rstrip(":–- ").strip()
            start((part+" · " if part else "")+h)
            continue
        item=ITEM.match(x)
        # Horizontal hours and list markers normally begin a new row. Hours
        # sometimes align with a continuation line: retain it if it is lower-case.
        if item:
            flush(); x=x[item.end():].strip()
        elif hours and para and (x[:1].isupper() or x.startswith("(")):
            flush()
        elif para and (para[-1].endswith((".", ";", "?")) and x[:1].isupper()):
            flush()
        # For named topic rows, separate a new heading rather than merge it
        # with the prior topic even where the hours column is vertically centred.
        elif para and re.match(r"^[A-Z][A-Za-z /&-]{2,65}:", x):
            flush()
        if x: para.append(x)
    finish()
    return sections

def import_courses(source):
    pages = source.split("\f")
    tables = "\n".join(pages[2:6])
    catalog = {}
    for line in tables.splitlines():
        row = re.match(r"\s*(ME/\S+)\s+(.+?)\s{2,}([A-Z]{2})\s+[-\d]+\s+[-\d]+\s+[-\d]+\s+[-\d]+\s+([\d.]+)\s+[\d+]+\s*$", line)
        if row:
            code,title,category,credit=row.groups()
            catalog[tail(code)]=(code.replace("//","/"),float(credit),category,base.norm(title))
    assert len(catalog)==60, len(catalog)
    # One course with two named component codes.
    code,credit,cat,title=catalog["114"];catalog["114"]=(code+" / ME/BS/CHEM/T/114",credit,cat,title)
    body = "\n".join(pages[6:])
    starts = list(CODE.finditer(body))
    assert len(starts)==123, len(starts)
    result=[]
    def add(code,name,credit,kind,modules,group=None):
        result.append(dict(univ=UNIVERSITY,reg=REGULATION,stream=STREAM,sem=semester(code),code=code,name=name,credit=credit,kind=kind,modules=modules,group=group))
    for i,m in enumerate(starts):
        detail_code = m[1].split()[0]
        t = tail(detail_code)
        chunk=body[m.end():starts[i+1].start() if i+1<len(starts) else len(body)]
        st=START.search(chunk); assert st,(t,"syllabus start")
        stop=STOP.search(chunk,st.end()); assert stop,(t,"syllabus end")
        name=base.norm(m[2]).strip(" :.")
        if t=="312": name += " Engineers"
        if name.isupper():name=name.title()
        name=re.sub(r"(?i)\b(iii[ab]|ii[ab])\b",lambda m:m[0].upper(),name)
        code,credit,category,_=catalog[t[:3]]
        group=GROUPS.get(t[:3]) if t[-1].isalpha() else None
        if group:code=code+t[-1]
        kind="Theory & practical" if "/TP/" in code else "Sessional" if "/S/" in code else "Theory"
        if t=="417":kind="Project / sessional"
        if t=="421":kind="Internship"
        raw=chunk[st.end():stop.start()]
        if t=="111":
            # Readings are retained in the original PDF; show the six main syllabus
            # units plus the explicitly listed consumer society, ecology and smart city topics.
            modules=[("Humanities and Sociology",["Evolution of science and technology","Civilization and approaches in society and technology","Science and technology revolution","Emergence of industrial society","Development of occupation and profession","Post-industrial society","Consumer society","Ecology and technology","Smart City"])]
        elif t=="112":
            modules=[
                ("Differential Calculus",["Successive differentiation (Leibnitz formula), Taylor’s theorem and Maclaurin’s series","Indeterminate forms","Functions of several variables: limit, continuity, differentiability and partial derivatives","Derivatives of composite and implicit functions; Euler’s theorem on homogeneous functions","Implicit functions, Jacobian and Taylor’s theorem (proof not required)","Maxima, minima and Lagrange’s method of undetermined multipliers"]),
                ("Integral Calculus",["Fundamental theorem of integral calculus","Improper integrals and tests of convergence","Beta and Gamma functions","Differentiation of integrals with variable limits","Double and triple integrals and their applications","Rectification, quadrature, volume and surface areas of solids of revolution"]),
                ("Sequences and Series",["Sequences and limits; convergence of series","Comparison, ratio and root tests","Absolute and conditional convergence; alternating series","Power series"])
            ]
        elif t=="113":
            modules=[
                ("Ordinary and Partial Differential Equations",["Second-order ODEs with constant coefficients and Cauchy–Euler equations","Series solutions: Frobenius method, Bessel’s and Legendre equations","Classification of second-order PDEs: elliptic, parabolic and hyperbolic","Separation of variables for wave, heat and Laplace equations"]),
                ("Linear Algebra",["Vector spaces, linear dependence/independence, subspaces, basis and dimensions","Linear transformations: range, kernel, rank, nullity and inverse","Rank–nullity theorem and matrix associated with a linear map","Inverse matrices, elementary operations, echelon form and rank","Solutions of systems of linear equations; Gauss–Jordan method","Characteristic equations, eigenvalues and eigenvectors","Cayley–Hamilton theorem and diagonalization"]),
                ("Probability",["Probability, independent random variables and conditional probability","Bayes’ theorem","Binomial and Poisson discrete distributions","Normal continuous distribution"])
            ]
        elif t=="121":
            modules=[
                ("Complex Analysis",["Limit, continuity, differentiability and analyticity of functions","Cauchy–Riemann equations","Line integrals in the complex plane; Cauchy’s integral theorem and formula","Taylor and Laurent series","Residue theorem and contour integrals"]),
                ("Fourier Series and Integral Transform",["Dirichlet conditions and sine/cosine Fourier series","Fourier transform: definitions, properties, inverse and convolution","Laplace transform: definition, properties, inverse, convolution and applications","Z-transform: properties and applications"]),
                ("Vector Calculus",["Vector functions of a scalar variable; limit, continuity and derivative","Directional derivatives, gradient, divergence and curl","Vector integration: line, surface and volume integrals","Green’s theorem in the plane, Gauss theorem and Stokes theorem, with applications"])
            ]
        elif t=="421":
            # Source refers the student to Annexure 1; enter its substantive choices,
            # allotment and assessment, not generic invented milestones.
            modules=[
                ("Internship choices",["Long-term industry internship (4–5 months)","Project at another academic or research institution (4–5 months)","Research project with a faculty member in another JU department (4–5 months)","Two short internships (2 months each)","Two-month internship plus two eligible open-elective online courses","Three-month internship plus one eligible open-elective online course","Departmental industry-collaborative/sponsored internship plus three eligible online courses (2-credit internship; course combinations as in Annexure 1)"]),
                ("Allotment and evaluation",["Submit internship preferences by semester 6 to the monitoring committee","Obtain committee recommendation on online courses and notify committee of any self-arranged placement","Complete the assigned internship/project and eligible online courses","Submit a report signed by the guide, research supervisor or industrial project supervisor before the final semester ends","Provide endorsed attendance documentation","Supervisor evaluation and departmental report assessment","15–20 minute presentation"])
            ]
        else:
            modules=modules_from_rows(raw,kind)
            assert modules,(t,name)
        add(code,name,credit,kind,modules,group)

    # Listed in the source summary, but no course-level syllabus is supplied.
    for t,name in [("216","Open Elective I"),("325","Open Elective II")]:
        code,credit,_,_=catalog[t]
        add(code,name,credit,"Syllabus pending (Faculty Council)",[])
    code,credit,_,_=catalog["316"]
    add(code+"I","Industrial Quality Management",credit,"Theory · syllabus not supplied",[],GROUPS["316"])

    result.sort(key=lambda c:(c["sem"],tail(c["code"])))
    counts=collections.Counter(c["group"] for c in result if c["group"])
    assert dict(counts)=={GROUPS[key]:n for key,n in OPTIONS.items()},counts
    assert len(result)==126
    assert len({c["code"] for c in result})==len(result)
    # Count only one course per elective basket and verify every semester's
    # published credit total, even where the detailed page conflicts with the overview.
    totals=[]
    for s in range(1,9):
        seen=set(); credit=0
        for c in result:
            if c["sem"]!=s:continue
            if c["group"] and c["group"] in seen:continue
            seen.add(c["group"]);credit+=c["credit"]
        totals.append(credit)
    assert totals==[22,21.5,20,21,21,21.5,14,12],totals
    return result

if __name__ == "__main__":
    courses=import_courses(base.convert(sys.argv[1]))
    for s in range(1,9):
        base.sql([c for c in courses if c["sem"]==s], HERE.parent/"neon"/f"013_ju_mechanical_sem{s}.sql")
    print("Courses by semester:",collections.Counter(c["sem"] for c in courses))
    print("TOTAL",len(courses),sum(len(c["modules"]) for c in courses),sum(len(ts) for c in courses for _,ts in c["modules"]))
    if len(sys.argv)>2:
        Path(sys.argv[2]).write_text("\n".join(f"{c['code']} | {c['name']} | {c['credit']} | {c['kind']} | {c['group'] or ''}\n"+"\n".join(f"  {name}:\n"+"\n".join("    "+t for t in ts) for name,ts in c["modules"]) for c in courses))
