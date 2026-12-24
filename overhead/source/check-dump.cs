static class App { public static int Run(string[] a) {
  Cat.Load(); var ci=CultureInfo.InvariantCulture; string s;
  while((s=Console.ReadLine())!=null){ var q=s.Split(' '); double jd=double.Parse(q[1],ci); var p=new Place("x",double.Parse(q[2],ci),double.Parse(q[3],ci),"UTC","");
   if(q[0]=="p"){ var e=new Eph(jd,p); var o=new List<string>(); for(int i=0;i<9;i++){ ref var b=ref e[(B)i]; o.Add(string.Create(ci,$"{b.TrueAlt/A.Deg:R},{b.Az/A.Deg:R},{b.Km:R},{b.Mag:R},{b.Lit:R},{b.Geo.Lon/A.Deg:R},{b.Geo.Lat/A.Deg:R},{b.Size/A.Deg:R}")); }
     foreach(var k in q[4].Split(',')){ var st=Cat.Stars[int.Parse(k)]; var h=e.ToHor*e.Star(st); o.Add(string.Create(ci,$"{h.Lat/A.Deg:R},{h.Lon/A.Deg:R}")); }
     for(int i=0;i<4;i++){ var v=e.JoveMoon(i); o.Add(string.Create(ci,$"{v.X:R},{v.Y:R},{v.Z:R}")); } var ax=e.MoonAxes(); var to=ax*(e[B.Moon].Geo.Unit*-1); o.Add(string.Create(ci,$"{to.Lat/A.Deg:R},{A.Turn(to.Lon)/A.Deg:R},{e.Ring/A.Deg:R}")); Console.WriteLine(string.Join(";",o)); }
   else { var w=(B)int.Parse(q[4]); Console.WriteLine(string.Join(";",Find.Crossings(t=>Find.Above(w,t,p),jd,jd+1).Select(c=>string.Create(ci,$"{c.jd:R},{(c.up?1:0)}")))); } }
  return 0; } }
