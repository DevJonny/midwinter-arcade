import os,subprocess,shutil,datetime as D
from boxes import B
import tempfile
P={'T':('Tamsin Orrell','t.orrell@harrowichdeep.example'),'R':('Robin Sethi','r.sethi@harrowichdeep.example'),'M':('Marcus Thwaite','m.thwaite@harrowichdeep.example'),'I':('Ifeoma Cole','ify@colesystems.example'),'B':('bench','bench@harrowichdeep.example'),'N':('Nobody Below','nobody@below.example')}
def g(cwd,*a,who='T',com=None,date=None,cdate=None):
    e=dict(os.environ,GIT_CONFIG_GLOBAL='/dev/null',GIT_CONFIG_SYSTEM='/dev/null',TZ='Europe/London')
    n,m=P[who];cn,cm=P[com or who]
    e.update(GIT_AUTHOR_NAME=n,GIT_AUTHOR_EMAIL=m,GIT_COMMITTER_NAME=cn,GIT_COMMITTER_EMAIL=cm)
    if date:e['GIT_AUTHOR_DATE']=date;e['GIT_COMMITTER_DATE']=cdate or date
    r=subprocess.run(['git',*a],cwd=cwd,env=e,capture_output=True,text=True)
    assert r.returncode==0,(a,r.stderr);return r.stdout
def boxtext(b,items,note=None):
    return f"Box:       {b['id']}\nClient:    {b['client']}\nShelf:     {b['shelf']}\nIntake kg: {b['kg']:.2f}\n\nContents\n"+''.join(f'  - {x}\n' for x in items)+(f'\nNote: {note}\n' if note else '')
README='''HARROWICH DEEP STORE: CATALOGUE

One file per box, in boxes/. If you change a file, say why. "Update" is not a
reason. "Fix" is not a reason. If you moved a comma, say you moved a comma.
                                                                   T.O.
'''
def build(dst,tmp):
    dst=os.path.abspath(dst)
    for p in(dst,tmp): shutil.rmtree(p,ignore_errors=True)
    os.makedirs(tmp);o=f'{tmp}/origin.git';g(tmp,'init','-q','--bare','-b','main',o)
    g(tmp,'init','-q','-b','main',dst);os.makedirs(dst+'/boxes')
    shutil.rmtree(dst+'/.git/hooks',ignore_errors=True)
    for k,v in(('gc.auto','0'),('user.name',P['T'][0]),('user.email',P['T'][1]),('maintenance.auto','false')): g(dst,'config',k,v)
    g(dst,'remote','add','origin',o)
    w=lambda p,s,r=dst:open(f'{r}/{p}','w').write(s)
    by={b['id']:b for b in B}
    log=[] # (who,date,msg,{path:content})
    clients=list(dict.fromkeys(b['client'] for b in B))
    def bx(i,items=None,note=None,**k): return {f'boxes/{i}.txt':boxtext({**by[i],**k},items or by[i]['items'],note)}
    log.append(('T','2026-01-12 09:05','Start the catalogue properly, out of the spreadsheet',{'README':README}))
    for n,c in enumerate(clients):
        log.append(('T',f'2026-01-{13+n:02d} {9+n%5}:{(n*13+7)%60:02d}',f'Add {c}',{f"boxes/{b['id']}.txt":boxtext(b,b['items']) for b in B if b['client']==c}))
    L=B
    def id_of(s): return [b['id'] for b in B if any(s in x for x in b['items'])][0]
    i=id_of('ferns');log.append(('R','2026-02-03 11:20','Ferns: there is one fern left that is not dust, so say "mostly"',bx(i,note='One fern is intact. Do not breathe on it.')))
    i=id_of('boot, left');log.append(('T','2026-02-17 10:02','Boot is a left boot, not a right boot. Checked by trying it on',bx(i,note='Size 9.')))
    i=id_of('teeth');log.append(('M','2026-03-04 15:41','Teeth: upper, not lower. I regret looking',bx(i,note='Still unclaimed.')))
    i=id_of('why these differ');log.append(('T','2026-03-19 09:30','Tides: client asks that "why these differ" stay in the description',bx(i,note='Wording agreed with client after nine letters.')))
    i=id_of('trophy, dented');log.append(('T','2026-04-02 14:12','Trophy provenance is disputed. Say so. Do not take a side',bx(i,note='We hold the trophy. We hold no opinion.')))
    log.append(('I','2026-04-21 12:05','Label printer config, part one of what I fear will be several',{'labels.conf':'printer = basement\nwidth_mm = 62\nangry = yes\n'}))
    i=id_of('IOU') if 0 else id_of('Pony');log.append(('T','2026-05-06 10:44','Ponies: "with remarks" is important, the remarks are the best bit',bx(i,note='e.g. "Duke, 1911. Will not be told."')))
    i=id_of('spaniel') if 0 else id_of('Dog portraits');log.append(('M','2026-06-11 16:20','Dogs: twelve not eleven. One was behind another one',bx(i,note='Spaniel is behind the greyhound.')))
    pre=len(log)
    i=id_of('sixpence');log.append(('T','2026-07-21 09:15','Wage tins: the sixpence is still there. Good',bx(i,note='Sixpence seen, 21 July.')))
    b=by[id_of('royalties')];log.append(('T','2026-08-06 11:32',f"{b['id']}: royalty ledgers returned to client at their request, letter on file",bx(b['id'],b['items'][1:],'Two ledgers (3.1 kg) returned to Dovecote, 6 Aug. Will weigh light in October.')))
    i=id_of('Petitions');log.append(('R','2026-09-02 13:50','Clock petitions: put the two bundles in date order so the argument makes sense',bx(i,note='1926 first. It does not help as much as you would hope.')))
    b=by[id_of('Shift books, No. 2')];log.append(('T','2026-09-22 10:18',f"{b['id']}: volume for 1962 lent to Harrowich Museum until Easter",bx(b['id'],['Shift books, No. 2 shaft, 1927-1961'],'1962 volume (1.9 kg) on loan, receipt on file.')))
    i=id_of('moon') if 0 else id_of('Friend or Employer');log.append(('T','2026-10-05 09:48','Moon lecture: restore the question mark',bx(i,note='The question mark is the whole lecture.')))
    log.append(('T','2026-10-21 17:02','October audit: weighed as found, nothing altered',{'AUDIT':'October 2026. All 60 boxes weighed, 19th to 21st. Weights are on the office drive.\nDescriptions left exactly as they were. What the boxes are supposed to hold is\nstill what is written here.\n'}))
    def commit(repo,e,com=None,cdate=None):
        for p,s in e[3].items(): w(p,s,repo)
        g(repo,'add','-A');g(repo,'commit','-q','-m',e[2],who=e[0],com=com,date=e[1],cdate=cdate)
    for k,e in enumerate(log):
        commit(dst,e)
        if k==pre-1: g(dst,'tag','base')
        if e[0]=='I': # Ify's forgotten branch
            t=f'{tmp}/ify';g(dst,'push','-q','origin','main',date=e[1]);g(tmp,'clone','-q',o,t);g(t,'switch','-q','-c','label-printer-fix')
            w('labels.conf','printer = basement\nwidth_mm = 62\nangry = yes\nretries = 40\n',t);g(t,'commit','-qam','Label printer: try again, forty times',who='I',date='2026-04-28 15:10')
            w('labels.conf','printer = basement\nwidth_mm = 62\nangry = yes\nretries = 40\nrotate = 90  # do not ask\n',t);g(t,'commit','-qam','Label printer: it was sideways',who='I',date='2026-05-19 15:44')
            g(t,'push','-q','origin','label-printer-fix')
    g(dst,'push','-q','origin','main',date='2026-10-21 17:03');g(dst,'fetch','-q',date='2026-10-21 23:30')
    # the rewriting: Saturday 24 October, from the bench
    c=f'{tmp}/bench';g(tmp,'clone','-q',o,c);g(c,'reset','-q','--hard',g(dst,'rev-parse','base').strip());g(dst,'tag','-d','base')
    tidy={f"boxes/{b['id']}.txt":boxtext(b,[b['false']]) for b in B if 'rob' in b}
    m=24;commit(c,('T','2026-07-14 10:30','Tidy up descriptions',tidy),com='B',cdate=f'2026-10-24 07:{m}')
    for e in log[pre:-1]:
        m+=1;commit(c,e,com='B',cdate=f'2026-10-24 07:{m}')
    g(c,'push','-q','--force','origin','main')
    g(dst,'fetch',date='2026-10-24 23:30')
    # somebody adds a box
    t=f'{tmp}/ify'
    w('boxes/HD-0000.txt','''Box:       HD-0000
Client:    None. Do not return to sender.
Shelf:     Off site
Intake kg: 60.00   (58 on recovery)

Contents
  - 1 archivist, female, slightly foxed, spine sound
  - 1 flask, empty

Condition
  Complete. Some salt.

Storage
  Dry. Within hearing of a bell buoy. Near a harmonium (occupied).
  To be kept from colleagues, one in particular, who has access to this
  catalogue, and only ever looks at the main shelf.

  If you have found this, you are the sort of person who looks in the branches.
  Good. Work out the rest and tell my sister. Not on a Sunday.
''',t)
    g(t,'add','-A');g(t,'commit','-qm','Add missing box',who='N',date='2026-10-28 18:10');g(t,'push','-q','origin','label-printer-fix')
    g(dst,'fetch',date='2026-10-28 23:30')
    g(dst,'remote','set-url','origin','git@git.harrowichdeep.example:catalogue.git')
    g(dst,'branch','--set-upstream-to=origin/main','main')
    fh=open(dst+'/.git/FETCH_HEAD').read().replace(o,'X').replace(o[:-4],'git.harrowichdeep.example:catalogue');open(dst+'/.git/FETCH_HEAD','w').write(fh)
    assert o not in subprocess.run(['grep','-ra',tmp,dst+'/.git'],capture_output=True,text=True).stdout
if __name__=='__main__':
    build('/tmp/cat','/tmp/cattmp')
    for a in(['status'],['log','--oneline','--graph','--all'],['log','-6','--format=%h %an | %cn %ci','origin/main'],['diff','--stat','main','origin/main'],['reflog','origin/main'],['fsck']): print(subprocess.run(['git',*a],cwd='/tmp/cat',capture_output=True,text=True).stdout)
    print(open('/tmp/cat/.git/FETCH_HEAD').read())
