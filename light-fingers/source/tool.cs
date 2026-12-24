static class Game { public static int Run(string[] a) {
 int N=int.Parse(a[0]); int gr=int.Parse(a[1]); int sk=int.Parse(a[2]); var res=new (double s,string t)[N];
 Parallel.For(0,N,i=>{ var name=Architect.Word(new Dice((ulong)i*31+1)); var p=Architect.Build(name,gr); var acts=new List<Act>(); var n=Bot.Play(p,sk,(ulong)i,acts); var kinds=n.Story.GroupBy(s=>s.What).ToDictionary(g=>g.Key,g=>g.Count()); double sc=0; if(n.Over==End.Away&&n.GotIt){ sc=10; foreach(var k in kinds) sc+= k.Key switch{Ev.Faint=>8,Ev.Globe=>8,Ev.Gasp=>4,Ev.Moths=>6,Ev.Sarc=>5,Ev.Shut=>5,Ev.Close=>5,Ev.Grabbed=>5,Ev.PutBack=>3,Ev.Slipped=>4,Ev.Smoke=>4,Ev.Smashed=>3,Ev.Fetched=>4,Ev.Batteries=>6,Ev.Coin=>4,_=>1}; sc-=Math.Max(0,n.Time-190)*.05; }
  string keys=string.Concat(acts.Select(x=>x.What switch{Do.Wait=>".",Do.Move=>"^>v<"[x.Arg].ToString(),Do.Smash=>"s",Do.Coin=>$"c{x.Arg};",Do.Smoke=>"b",Do.Drop=>$"d{x.Arg+1}",_=>"u"}));
  var pg=Paper.Write(n);
  res[i]=(sc,$"{sc:0} {name} {gr} t{n.Time} {n.Over} {string.Join(",",p.Cases.Select(c=>c.What))} | {string.Join(" ",kinds.Select(k=>k.Key+":"+k.Value))}\n   {pg.Head} // {pg.Rank}\n   "+string.Join("\n   ",pg.Body)+"\n   "+keys); });
 foreach(var r in res.OrderByDescending(r=>r.s).Take(int.Parse(a[3]))) Console.WriteLine(r.t); return 0; } }
