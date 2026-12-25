"""Build additive, stable-ID seed migrations from the two supplied source PDFs.
Usage: python scripts/import-university-syllabi.py CU.pdf JU.pdf
Requires pdftotext. No student data is read or modified.
"""
import re, sys, subprocess, uuid
from pathlib import Path
from collections import Counter

ROOT=Path(__file__).resolve().parents[1]
CU='University of Calcutta'; JU='Jadavpur University'; COMMON='CU Chemical Technology Common'
TRACKS={'CER':'Chemical Technology (Ceramic Engineering)','OLT':'Chemical Technology (Oil Technology)','PPR':'Chemical Technology (Petrochemicals & Petroleum Refinery)','PFC':'Chemical Technology (Pharmaceutical & Fine Chemicals)'}
NS=uuid.UUID('a7cc6dde-1ed7-48da-ac23-c756512deab2')
def uid(*parts): return str(uuid.uuid5(NS,'|'.join(map(str,parts))))
def norm(s): return re.sub(r'\s+',' ',s).strip()
def convert(path): return subprocess.check_output(['pdftotext','-layout',path,'-'],text=True)
def clean(t):
    return [x.strip() for x in t.replace('\f','\n').splitlines() if not re.match(r'^\s*(?:\d+|Paper\s+\d+|Semester\s*[-–]?\s*[IVX]+|\((?:Theory|Practical)\)|(?:FIRST|SECOND|THIRD|FOURTH) YEAR (?:FIRST|SECOND) SEMESTER|Theoretical Papers|Practical Papers|(?:Theory|Practical)|\d+\s+Marks\s*/\s*\d+\s+Credits|UG/CNE/IN/\d+)\s*$',x,re.I)]
def strip_hours(t): return re.sub(r'\s*(?:\[\d+\s*[LT]?\]|\s{2,}\d+\s*L(?:\s*\+\s*\d+\s*T)?)\s*$','',t).strip()
MODULE=re.compile(r'^(?:(Theory|Laboratory|Course)\s+)?(Module|Experiment)\s*[-–]?\s*([IVX]+|\d+)\s*[:.\-–]?\s*(.*)$',re.I)
STOP=re.compile(r'^(?:Recommended\s+Books?|Reference(?:\s+Books?|\s+Texts?)?|Text(?:/Reference)?\s*Books?|Books(?:\s+(?:Recommended|for Reference))?|Course\s+Outcomes?|Content Delivery Method|CO\s*[-–]\s*PO Mapping|Suggested Reading|Bibliography)\b\s*[:.\-–]*\s*$',re.I)
OBJ=re.compile(r'^Course\s+Objectives?\b',re.I)
LAB=re.compile(r'^(?:EXERCISES\s*:|Experiments(?:\s+on the following topic)?\s*:|List of [Ee]xperiments.*|(?:Laboratory experiments based on|A course of laboratory experiments).*|.{0,75}\b(?:Laboratory|Lab|Sessional)(?:\s+\([^)]*\))?(?:\s+Syllabus)?\s*:?)$',re.I)
ITEM=re.compile(r'^(?:[•▪●]|\(?\d{1,2}[.)]|\(?[ivx]{1,4}[.)]|\([a-z]\)[:.]?|[a-z][.)])\s*',re.I)
def pieces(p):
    p=norm(p).strip(' ;')
    if not p:return []
    # Split complete clauses at semicolons; preserve sequences instead of treating each word as a topic.
    parts=re.split(r';\s+(?=[A-Z0-9])|(?<=[a-z][a-z]\.)\s+(?=[A-Z][a-z])',p)
    out=[]
    for part in parts:
        part=part.strip(' ;')
        if not part or re.fullmatch(r'[\d.]+|[A-Z]\.',part):continue
        while len(part)>145:
            cut=max(part.rfind(delim,0,143)+len(delim) for delim in [', ','; ','. ',' – ']) 
            if cut<55: cut=part.rfind(' ',0,143)
            if cut<1: cut=143
            out.append(part[:cut].strip(' ,;'));part=part[cut:].strip(' ,;')
        if part:out.append(part)
    return out
def module_name(content,fallback):
    q=norm(content)
    # Use a source heading if possible, not an invented module topic.
    head=re.split(r'[:;]| – | - ',q,1)[0].strip()
    if 3<=len(head)<=95 and (len(head.split())<=12):return head
    return fallback
def build_modules(lines,kind,*,ju=False,initial_heading=None):
    sections=[]; subsection=''; title=initial_heading or ('Practical work' if kind in ('Practical','Sessional') else 'Syllabus'); buf=[]; paragraph=[]; inactive=False; obj=False
    def flush_p():
        nonlocal paragraph
        if paragraph:
            buf.extend(pieces(' '.join(paragraph)));paragraph=[]
    def finish():
        nonlocal buf
        flush_p()
        if buf:
            # Prevent duplicated topic names within a module while retaining order.
            sections.append((title,list(dict.fromkeys(buf))))
            buf=[]
    def new(name):
        nonlocal title,inactive,obj
        finish();title=norm(name).strip(' :')[:150] or 'Syllabus';inactive=False;obj=False
    for raw in lines:
        x=raw.strip()
        if not x:flush_p();continue
        x=strip_hours(x)
        if not x:continue
        mod=MODULE.match(x)
        if re.match(r'^\d\.\d\.?\s+\D',x):
            finish();subsection=re.sub(r'^\d\.\d\.?\s+','',x).rstrip(':');title=subsection;inactive=False;obj=False;continue
        if mod:
            prefix,label,num,rest=mod.groups(); tag=' '.join(y for y in [prefix,label,num] if y)
            name=module_name(rest,tag)
            new((subsection+' · ' if subsection else '')+(tag+' — '+name if name!=tag else tag))
            if rest: paragraph=[rest]
            continue
        # Supplementary laboratory blocks may follow course outcomes and bibliography.
        if (LAB.match(x) and not re.match(r'^(?:CO\d|PO\d|PSO\d|[a-z])',x) and not (paragraph and not paragraph[-1].endswith(('.',':',';')) and not re.match(r'^(?:Laboratory experiments|A course of laboratory experiments|List of|Experiments|EXERCISES)',x,re.I))) or re.match(r'^(?:Fitting Shop|Carpentry Shop|Forging Shop|Welding Shop|Sheet metal work)\s*:',x,re.I):
            if re.match(r'^(?:List of|Experiments:|EXERCISES:)',x,re.I) and not inactive and not obj and not buf and not paragraph:continue
            if not (inactive or obj) and ('laboratory experiments' in x.lower() or 'course of laboratory' in x.lower()):
                new('Laboratory experiments');paragraph=[x];continue
            new(module_name(x,'Laboratory work'))
            if ':' in x and x.split(':',1)[1].strip():paragraph=[x.split(':',1)[1].strip()]
            continue
        if STOP.match(x) or re.match(r'^(?:CO\s*[-–]\s*PO Mapping|Course Outcomes?\b|Content Delivery Method\b|Reference Books?\s*:|Recommended Books?\s*[:\-–])',x,re.I):
            finish();inactive=True;obj=False;continue
        if OBJ.match(x):finish();obj=True;continue
        if inactive or obj:continue
        if re.match(r'^(?:Syllabus|Contact Hours:.*|Credits:.*|Exp\.?|No\.|Name of Experiment|\d+\s+[LT]\b)\s*$',x,re.I):continue
        if x.startswith('Course Objective') or re.match(r'^(?:CO|PO|PSO)\d+[:\s]',x):continue
        if ju and x in ['C Programming','Numerical Methods','Basic Electronics','Electrical Engineering']:
            new(x);continue
        # Split enumerated exercises and independent source sentences, but join wrapped lines.
        match=ITEM.match(x)
        if match:
            flush_p();paragraph=[x[match.end():]];continue
        if re.match(r'^\d{1,2}\s{2,}\S',raw.strip()):
            flush_p();paragraph=[re.sub(r'^\d+\s+','',x)];continue
        if paragraph and (paragraph[-1].endswith(('.', ';','!','?')) or (re.match(r'^[A-Z][A-Za-z &/\-]{2,55}:',x) and not paragraph[-1].endswith((':','-',',')))):
            flush_p()
        paragraph.append(x)
    finish()
    # Unnumbered courses are displayed in source-order blocks, not as invented official modules.
    final=[]
    for name,topics in sections:
        if len(topics)>14:
            for i in range(0,len(topics),12):final.append((name+(f' · Part {i//12+1}' if len(topics)>12 else ''),topics[i:i+12]))
        else:final.append((name,topics))
    return final

def course(univ,reg,stream,sem,code,name,credit,kind,lines,group=None,heading=None):
    modules=build_modules(lines,kind,ju=univ==JU,initial_heading=heading)
    if not modules: raise ValueError(f'No study content extracted: {code} {name}')
    return dict(univ=univ,reg=reg,stream=stream,sem=sem,code=code,name=norm(name),credit=credit,kind=kind,modules=modules,group=group)
def calcutta(t):
    t='\n'.join(t.split('\f')[15:])
    ms=list(re.finditer(r'^\s*Course\s+([A-Z]{2,3}\s*\d{3})\b[^\n]*$',t,re.M))
    assert len(ms)==63,len(ms)
    result=[]
    for i,m in enumerate(ms):
        code=norm(m[1]).replace(' ',''); sem=int(re.search(r'\d',code)[0]); lines=clean(t[m.end():ms[i+1].start() if i+1<len(ms) else len(t)])
        while lines and not lines[0]:lines.pop(0)
        cr=re.search(r'/\s*(\d+(?:\.\d+)?)\s*Credits?',m[0],re.I)
        credit=float(cr[1]) if cr else 4
        pos=int(code[-2:]); kind='Theory' if pos<= (5 if sem<=2 else 4 if sem<=6 else 3 if sem==7 else 2) else 'Practical'
        if sem==2 and pos==6: kind='Practical'
        if code in ('CT705','CT706','CT707','CT803','CT804','CT805'):kind='Project / assessment'
        spec=[(n,re.match(r'^(CER|OLT|PPR|PFC)\s*:\s*(.+)$',line)) for n,line in enumerate(lines)]
        spec=[(n,x) for n,x in spec if x]
        if spec:
            assert len(spec)==4,(code,spec)
            for j,(n,x) in enumerate(spec):
                name=norm(x[2]).rstrip(':')
                if code=='CT507' and x[1]=='PFC':name=name.replace('Lab II','Lab III')
                result.append(course(CU,'2019–20',TRACKS[x[1]],sem,code,name,credit,kind,lines[n+1:spec[j+1][0] if j+1<len(spec) else len(lines)]))
            continue
        if code in ('CT503','CT603','CT702'):
            matches=[(n,re.match(r'^[ABC]\.\s+(Safety|Industrial Pollution|Project Engineering|Nanotechnology|Sol.Gel|Numerical Analysis|Optimization method).*',line,re.I)) for n,line in enumerate(lines)]
            matches=[(n,x) for n,x in matches if x]
            assert len(matches)==(3 if code=='CT503' else 2),(code,matches)
            for j,(n,x) in enumerate(matches):
                result.append(course(CU,'2019–20',COMMON,sem,code+chr(65+j),lines[n][3:],credit,kind,lines[n+1:matches[j+1][0] if j+1<len(matches) else len(lines)],group=code))
            continue
        name=lines.pop(0) if code!='EE109' else 'Basic Electrical Engineering Lab'
        if code=='HU101':heading='Communicative English, management and social sciences'
        else:heading=None
        if code=='CT304' and lines and lines[0].startswith('(Fluid'):name+=' '+lines.pop(0)
        result.append(course(CU,'2019–20',COMMON,sem,code,name,credit,kind,lines,heading=heading))
    assert len(result)==100,len(result)
    return result
def jadavpur(t):
    ms=list(re.finditer(r'^\s*(UG/CNE/[^\s]+)\s{2,}([^\n]+)$',t,re.M))
    assert len(ms)==53,len(ms)
    result=[]
    for i,m in enumerate(ms):
        code=m[1];name=norm(m[2]); tail=code.split('/')[-1];sem=(int(tail[0])-1)*2+int(tail[1]);raw=t[m.end():ms[i+1].start() if i+1<len(ms) else len(t)]
        credit=float(re.search(r'Credits:\s*(\d+(?:\.\d+)?)',raw)[1])
        kind='Theory & practical' if '/TP/' in code else 'Sessional' if '/S/' in code else 'Theory'
        if '/PS/' in code:kind='Project / sessional'
        group=tail[:-1] if tail[-1].isalpha() else None
        if tail=='421':
            code='UG/CNE/IN/420 / UG/CNE/IN/421 / UG/CNE/IN/422';kind='Internship';sem=8;lines=['Internship (12 credits; specific placement and assessment as assigned by the department).']
        elif tail=='416':kind='Assessment';lines=['Grand viva based on entire curriculum']
        else:
            start=re.search(r'^\s*Syllabus\s*$',raw,re.M)
            assert start,(code,name);lines=clean(raw[start.end():])
        result.append(course(JU,'Supplied syllabus','Construction Engineering',sem,code,name,credit,kind,lines,group))
    return result

def q(s):
    if s is None:return 'NULL'
    if isinstance(s,(int,float)):return str(s)
    return "'"+str(s).replace("'","''")+"'"
def sql(courses,path):
    groups=list(dict.fromkeys((c['univ'],c['reg'],c['stream'],c['sem']) for c in courses))
    rows={'curricula':[],'subjects':[],'modules':[],'topics':[]}
    for key in groups:rows['curricula'].append((*key,'published'))
    colors=['#a5dcca','#e7afee','#e7bd76','#b5b6f3','#95d9aa','#ffce77']
    for pos,c in enumerate(courses):
        u,r,s,n,code,name,credit,kind,mods,group=(c[k] for k in ('univ','reg','stream','sem','code','name','credit','kind','modules','group'))
        sid=uid(u,r,s,n,code)
        curr='(SELECT id FROM covered.curricula WHERE university='+q(u)+' AND regulation='+q(r)+' AND stream='+q(s)+' AND semester='+str(n)+')'
        rows['subjects'].append((sid,curr,name,code,colors[pos%len(colors)],pos,'published',credit,kind,group))
        for mi,(mn,ts) in enumerate(mods):
            mid=uid(sid,'module',mi);rows['modules'].append((mid,sid,mn,mi,'published'))
            for ti,topic in enumerate(ts):rows['topics'].append((uid(mid,'topic',ti),mid,topic,ti,'published'))
    columns={'curricula':'university,regulation,stream,semester,status','subjects':'id,curriculum_id,name,code,color,position,status,credits,course_type,option_group','modules':'id,subject_id,name,position,status','topics':'id,module_id,name,position,status'}
    lines=['-- Generated from the supplied university syllabus PDF. Stable, additive IDs; no student records are changed.']
    for table,rs in rows.items():
        for i in range(0,len(rs),100):
            vals=['('+','.join(x if isinstance(x,str) and x.startswith('(SELECT id FROM covered.curricula') else q(x) for x in row)+')' for row in rs[i:i+100]]
            conflict='(university,regulation,stream,semester)' if table=='curricula' else '(id)'
            lines.append('INSERT INTO covered.'+table+'('+columns[table]+') VALUES\n'+',\n'.join(vals)+'\nON CONFLICT'+conflict+' DO NOTHING;')
    path.write_text('\n-- statement\n'.join(lines)+'\n')
    print(path.name, {k:len(v) for k,v in rows.items()})
    return rows
if __name__=='__main__':
    cu=calcutta(convert(sys.argv[1]));ju=jadavpur(convert(sys.argv[2]))
    for courses,prefix in [(cu,'010_calcutta'),(ju,'011_jadavpur')]:
        for sem in range(1,9):
            ss=[c for c in courses if c['sem']==sem]
            sql(ss,ROOT/'neon'/f'{prefix}_sem{sem}.sql')
        print(Counter(c['sem'] for c in courses))
    # Auditable plain-text catalogue review (local only).
    for courses,prefix in [(cu,'cu'),(ju,'ju')]:
        Path('/tmp/'+prefix+'_catalog_review.txt').write_text('\n'.join(f"{c['code']} | {c['stream']} | {c['name']} | {c['credit']} | {c['kind']}\n"+'\n'.join(f"  {m}: {len(ts)} | "+' / '.join(ts[:2]) for m,ts in c['modules']) for c in courses))
