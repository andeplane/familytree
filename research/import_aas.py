"""Rebuild search-only branches from the locally archived Aas register.

A report number is a locator, not a person ID. The register sometimes
lists the same children under both lines. Keep those cross-links, not
multiple copies of the person. Never use the register as corroboration
of itself.
"""
from pathlib import Path
from collections import defaultdict
from html import unescape
import re
import json

root=Path(__file__).resolve().parents[1]
raw=(root/'references/other/ref-094.html').read_text()
db=json.loads((root/'people.json').read_text())
areas=json.loads((root/'places.json').read_text())['areas']

def clean(s):
    return ' '.join(unescape(re.sub('<[^>]*>', ' ', s)).split())

parts=re.split(r'<b>(\d+)</b>\.',raw)[1:]
entries={int(k):v for k,v in zip(parts[::2],parts[1::2])}
children={}
families={}
for parent,article in entries.items():
    for j,(head,list_html) in enumerate(re.findall(r'Barn av ([^<]*?):<br>\s*<ul>(.*?)</ul>',article,re.S)):
        parents=clean(head).split(',')[0].removesuffix(' var').removesuffix(' er').removesuffix(' omfatter').split(' og ')
        families[parent,j]=parents
        for item in re.findall('<li>(.*?)</li>',list_html,re.S):
            text=clean(item)
            m=re.match(r'(?:\+ )?(\d+) [ivx]+\. (.*)',text)
            assert m,text
            k,content=int(m[1]),m[2]
            name=re.split(r' ble | er | giftet | døde | var | hadde | lever | Han | Hun |,',content)[0].strip(' .')
            assert k not in children,k
            children[k]=(parent,j,name,content)
assert set(children)==set(range(2,1303)),set(range(2,1303))-set(children)

def date(content,event):
    m=re.search(event+r'(?: den \d+ \w+| i| cirka)? (\d{4})',content)
    return (('c. ' if 'cirka' in m[0] else '')+m[1]) if m else ''

def gender(k):
    if k==1:return 'M'
    # Only explicit references to this person, not a spouse's parents.
    text=children[k][3]+' '+clean(entries.get(k,'')).split('Barn av')[0]
    pronoun=re.search(r'\b(Han|Hun)\b',text)
    if pronoun:return 'M' if pronoun[1]=='Han' else 'F'
    n=children[k][2]
    return 'F' if 'datter' in n else 'M' if 'søn' in n else ''

def existing(k):
    return {1:6588,2:3294,8:1647,23:823,53:411,101:205,181:102,425:51}.get(k,20000+k)

# These named spouses already have an ID on the other side. Identical
# sets of named children are listed in the two entries in each case.
spouses={50:23003,197:23038,981:23023}
old={1:6588,2:3294,**spouses}
for k in range(2,1303):
    if k==8 or children[k][0] in old and children[k][0] not in (1,2,*spouses):
        if k!=1233:
            old[k]=existing(k)
            assert str(old[k]) in db,k
# Both parents descend from Aas in each of these households. Match by
# parent pair, first and last names, year, and the actual two lists.
pairs=[(50,51),(56,58),(64,70),(125,133),(134,217),(336,369),(387,793),
       (744,747),(877,878),(903,981),(197,923)]
alias={}
for a,b in pairs:
    by_child=defaultdict(list)
    for k,(i,j,n,content) in children.items():
        if i in (a,b) and set(families[i,j])=={children[a][2],children[b][2]}:
            by_child[n,date(content,'ble født')].append(k)
    assert by_child,(a,b)
    for key,ks in by_child.items():
        assert len(ks)==2,(key,ks)
        keep=min(ks,key=lambda k:(k not in old,k not in entries,k))
        alias[next(k for k in ks if k!=keep)]=keep
print('Collapsed repeated child entries',len(alias))

def gid(k):
    k=alias.get(k,k)
    return old.get(k,30000+k)

def profile(i,n,nb,en,**more):
    return dict(id=i,n=n,refs=['ref-094'],nb=nb,en=en,t='Single-source lead',**more)

rows=[]
for id,n,sex,k,child in [
    (34001,'Lars Larsen','M',1,6589),(34002,'Susanne Caspersdatter','F',1,6589),
    (34003,'Peder Pedersen Braad','M',2,3295),(34004,'Karen Hansdatter','F',2,3295)]:
    assert n in clean(entries[k])
    name=db[str(child)]['n']
    rows.append(profile(id,n,f'Berntsen oppgir {n} som forelder til {name} i Aas-registeret, nr. {k}.',
        f'Berntsen names {n} as a parent of {name} in Aas register entry {k}.',
        children=[child],sex=sex,ancestor=True))
# Build only households attached to a numbered child. Partners stay
# separate unless the register independently identifies both lines.
partners={(1,0):6589,(2,0):3295}
for a,b in pairs:
    for u,v in [(a,b),(b,a)]:
        for key,names in families.items():
            if key[0]==u and names[1:]==[children[v][2]]:partners[key]=gid(v)

for index,((p,j),names) in enumerate(sorted(families.items())):
    if (p,j) in partners or len(names)!=2 or (p in old and p not in spouses):continue
    if all(k in alias or '--?--' in row[2] for k,row in children.items() if row[:2]==(p,j)):continue
    key=32000+index
    partners[p,j]=key
    # Do not infer sex from a given name.
    opts={}
    if p==3 and names[1]=='Berit Pedersdatter':opts={'pa':[34003,34004],'sex':'F'}
    rows.append(profile(key,names[1],
        f'Oppført som medforelder sammen med {names[0]} i Berntsens Aas-register, nr. {p}.',
        f'Listed as a co-parent with {names[0]} in Berntsen’s Aas register, entry {p}.',**opts))

for k,(p,j,name,content) in sorted(children.items()):
    if k in old or k in alias or '--?--' in name:continue
    mate=partners.get((p,j))
    assert mate or len(families[p,j])==1,(p,j,k,name)
    parents=[gid(p)]+([mate] if mate else [])
    if gender(p)=='F':parents.reverse()
    # Isolate the numbered person's own birth and death sentences.
    about=content.split(' Han giftet')[0].split(' Hun giftet')[0]
    b=date(about,'ble født')
    d=date(content,r'(?:Han |Hun |^'+re.escape(name)+r' )døde')
    if not d and k in entries:d=date(clean(entries[k]).split('Barn av')[0],r'(?:Han |Hun )døde')
    if b and d:assert int(b[-4:])<=int(d[-4:]),(name,b,d)
    y='  ·  '.join(part for part in ['b. '+b if b else '', 'd. '+d if d else ''] if part)
    family=' og '.join(families[p,j])
    english=' and '.join(families[p,j])
    no=f'Nr. {k} i Berntsens Aas-register, oppført som barn av {family} under nr. {p}.'
    en=f'Entry {k} in Berntsen’s Aas register, listed as a child of {english} under entry {p}.'
    opts={}
    m=re.search(r'ble født(?: den \d+ \w+| i| cirka) \d{4} i ([^.;]+)',about)
    if b and m:
        place=m[1].strip()
        if not re.search(r'\d| giftet | døde |\(| Hun | Han ',place):
            loc={'type':'birth','place':place,'key':'ref-094'}
            area=next((s.strip() for s in place.split(',') if s.strip() in areas),None)
            if area:loc['area']=area
            opts['locations']=[loc]
    rows.append(profile(gid(k),name,no,en,pa=parents,sex=gender(k),y=y,**opts))
# Three spouses already in the tree also appear under their parents.
updates={gid(k):[] for k in spouses}
for k,i in spouses.items():
    p,j,_,_=children[k]
    updates[i]=[gid(p),partners[p,j]]
for row in rows:
    for child,parents in updates.items():
        if row['id'] in parents:row.setdefault('children',[]).append(child)
ids={x['id'] for x in rows}
assert len(ids)==len(rows)
for row in rows:
    assert all(k in ids or str(k) in db for k in row.get('pa',[])),row
print('Additional profiles',len(ids))
print('With place',sum('locations' in r for r in rows))
if __name__=='__main__':
    other=root/'research/other-branches.json'
    extra=json.loads(other.read_text()) if other.exists() else []
    (root/'descendants.json').write_text(json.dumps(rows+extra,indent=2,ensure_ascii=False)+'\n')
