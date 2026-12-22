// ---------- resorts: everything that differs between ski areas ----------
window.RESORTS={
  matterhorn:{
    id:"matterhorn", name:"Matterhorn Ski Paradise", short:"Cervinia · Zermatt", flag:"🇮🇹🇨🇭", scheme:"eu", tz:"Europe/Rome", currency:"€ / CHF",
    center:[45.9763,7.6586], centerName:"the Matterhorn",
    villages:[["Zermatt",46.0207,7.7491],["Breuil-Cervinia",45.9345,7.6305],["Valtournenche",45.8770,7.6240]],
    peak:{ll:[45.9763,7.6586],t:"▲ Matterhorn 4478"},
    places:[["Valtur Cervinia Cristallo (hotel)",45.9338,7.6352,"🏨"],["Zermatt village",46.0207,7.7491,"🏘️"],["Breuil-Cervinia village",45.9345,7.6305,"🏘️"],["Valtournenche village",45.877,7.624,"🏘️"]],
    trip:{name:"Cervinia ⇄ Zermatt day",
      stops:[["Valtur Cristallo (start)",45.9338,7.6352,""],["Zum See (lunch)",46.00656,7.73191,"12:00"],["Zermatt – Matterhorn Express",46.0146,7.7427,"14:15"],["Valtur Cristallo (home)",45.9338,7.6352,""]],
      cut:[["Leave lunch","13:40"],["Last lift up from Zermatt for Cervinia","14:50"],["Furggsattel last chair","15:20"],["Glacier Ride II last","15:30"],["Plateau Rosà (Italy) closes","16:10"]]},
    // Winter 2026/27 closing times (cervinia.it lift timetable; Zermatt last connections for Cervinia, January). Editable in the app.
    liftTimes:[
      {label:"Breuil – Plan Maison gondola",keys:["Plan Maison|gondola"],close:"16:50"},
      {label:"Breuil – Plan Maison cable car",keys:["Plan Maison|cable_car"],close:"16:00"},
      {label:"Plan Maison chairlift",keys:["Plan Maison|chair_lift"],close:"15:40"},
      {label:"Cime Bianche Laghi",keys:["Cime Bianche Laghi"],close:"16:20"},
      {label:"Plateau Rosà cable car",keys:["Funivia del Plateau Rosa"],close:"16:10"},
      {label:"Bontadini chairlift",keys:["Bontadini"],close:"15:50"},
      {label:"Fornet chairlift",keys:["Fornet"],close:"15:50"},
      {label:"Zermatt – Furi (last up for Cervinia)",keys:["Zermatt - Furi","Matterhorn Express 1"],close:"14:50"},
      {label:"Furggsattel chairlift",keys:["Furggsattel Gletscherbahn"],close:"15:20"},
      {label:"Matterhorn Glacier Ride II",keys:["Matterhorn Glacier Ride II"],close:"15:30"},
      {label:"Trockener Steg – Klein Matterhorn",keys:["Trockener Steg - Klein Matterhorn Glacier Ride","Trockener Steg - Matterhorn glacier paradise"],close:"15:30"}],
    wind:[
      {n:"Plateau Rosà / Testa Grigia",ll:[45.9392,7.7075],e:3480,lifts:"Plateau Rosà cable car, Cime Bianche Laghi, Furggsattel"},
      {n:"Plan Maison",ll:[45.9408,7.6542],e:2555,lifts:"Plan Maison – Cime Bianche Laghi"},
      {n:"Trockener Steg",ll:[45.9640,7.7220],e:2939,lifts:"Furi – Trockener Steg, Furggsattel"},
      {n:"Klein Matterhorn",ll:[45.9385,7.7300],e:3883,lifts:"Glacier Ride, Glacier Ride II"}],
    windNote:"Crossing lifts at Plateau Rosà and Plan Maison usually close first.",
    status:[{flag:"🇮🇹",label:"Cervinia live status",url:"https://www.cervinia.it/en/inverno/impianti-e-piste-zermatt"},
            {flag:"🇨🇭",label:"Zermatt live status",url:"https://www.matterhornparadise.ch/en/information/lifts-and-pistes"}],
    live:["zermatt","cervinia"],
    view3d:{ex:1.12,dist:13000,fog:[26000,60000]},
    tips:[
      ["Crossing tips",`<li><b>Ticket:</b> crossing needs International validity for that day, either an International pass or a one-day upgrade. A Cervinia-only pass doesn't cover the lifts back up from the Swiss side.</li>
        <li><b>Italy:</b> third-party liability insurance is mandatory on Italian slopes.</li>
        <li><b>Wind:</b> the crossing lifts at Plateau Rosà / Testa Grigia and Plan Maison–Laghi close first in wind. If they're shut in the morning, skip the crossing.</li>
        <li class="warnbox"><b>Winter 2026/27:</b> Zermatt's timetable lists a revision closure from 7 Jan to 26 Feb 2027 near the Testa Grigia / Glacier Ride II row. If it's shut, mark it closed and the route home will use the Furggsattel chair.</li>
        <li>Switzerland uses CHF and cards work everywhere. Keep your phone warm, since batteries die fast at 3,500 m.</li>`],
      ["Snowboard notes",`<li>Plateau Rosà / Testa Grigia and the top of the Theodul glacier are long and flat. Carry speed and be ready to unstrap and skate.</li>
        <li>Turn on <i>Avoid drag lifts</i> and the planner prefers chairs, gondolas and cable cars.</li>
        <li>Marked runs (blue/red/black) are patrolled. Dotted orange lines are ski routes or freeride, which are not groomed and not for this plan.</li>
        <li>The Ventina home run is about 11 km. Late in the day it gets choppy, so save your legs.</li>`],
      ["If you're late",`<li>Open the map and tap <b>🏠 Home</b>. It routes from where you are to your trip's last stop and flags any lift with a last-ride time.</li>
        <li>If the route home uses a lift that's already past its key time, ask lift staff right away about alternatives.</li>
        <li>Stuck on the wrong side, you're looking at a roughly 5-hour taxi (around €500) or a night in Zermatt. Treat the cut-offs as hard.</li>`]]
  },
  tremblant:{
    id:"tremblant", name:"Mont Tremblant", short:"Québec, Canada", flag:"🇨🇦", scheme:"na", tz:"America/Toronto", currency:"CAD",
    center:[46.2201,-74.5528], centerName:"the Tremblant summit",
    villages:[["Tremblant Village",46.2125,-74.5852],["Versant Soleil",46.2030,-74.5672],["North Side base",46.2246,-74.5232]],
    peak:{ll:[46.2201,-74.5528],t:"▲ Summit 875"},
    places:[["Tremblant pedestrian village",46.2125,-74.5852,"🏘️"],["Summit · Grand Manitou",46.2203,-74.5534,"🏔️"],["North Side base · Duncan & Expo",46.2245,-74.5234,"⛷️"],["Versant Soleil base · Casino & Soleil Express",46.2029,-74.5668,"☀️"]],
    trip:{name:"Tremblant day",
      stops:[["Village (start)",46.2131,-74.5841,""],["North Side · Duncan Express",46.2242,-74.5231,"10:30"],["Summit · Grand Manitou (lunch)",46.2203,-74.5534,"12:30"],["Versant Soleil · Soleil Express",46.2026,-74.5663,""],["Village (home)",46.2131,-74.5841,""]],
      cut:[["Lifts close","16:00"]]},
    // Typical closing times. Edit them for your date in the app, since they change through the season.
    liftTimes:[
      {label:"Télécabine Express (gondola)",keys:["Télécabine Express"],close:"16:00"},
      {label:"Flying Mile Express",keys:["Flying Mile Express"],close:"16:00"},
      {label:"TGV",keys:["TGV"],close:"16:00"},
      {label:"Lowell Thomas Express",keys:["Lowell Thomas Express"],close:"16:00"},
      {label:"Duncan Express",keys:["Duncan Express"],close:"16:00"},
      {label:"Expo Express",keys:["Expo Express"],close:"16:00"},
      {label:"Edge",keys:["Edge"],close:"15:30"},
      {label:"Soleil Express",keys:["Soleil Express"],close:"16:00"},
      {label:"Casino Express (gondola)",keys:["Casino Express"],close:"16:00"}],
    wind:[
      {n:"Summit",ll:[46.2201,-74.5528],e:875,lifts:"Télécabine Express, TGV, Lowell Thomas, Duncan, Soleil Express"},
      {n:"The Edge",ll:[46.2320,-74.5531],e:840,lifts:"Edge"}],
    windNote:"Watch the wind chill too: January summit temperatures often fall below −20 °C.",
    status:[{flag:"🇨🇦",label:"Tremblant live trails & lifts",url:"https://www.tremblant.ca/mountain-village/maps"}],
    live:["tremblant"],
    view3d:{ex:2,dist:8000,fog:[18000,40000],lab:.45,center:true},
    tips:[
      ["Mountain tips",`<li><b>Four sides:</b> the South Side above the village, the North Side, Versant Soleil and the Edge. The gondola and the summit connect them all.</li>
        <li><b>Cold:</b> January can drop well below −20 °C with wind chill at the summit. Cover skin, keep your phone in an inside pocket, and warm up in the summit lodge.</li>
        <li>The North Side gets the morning sun later and stays colder; Versant Soleil is the sunny side, best in the afternoon.</li>
        <li>Tickets: Tremblant is on the Ikon Pass. Check reservation rules for your pass before you go.</li>`],
      ["Snowboard notes",`<li>Long green connectors between the sides can be flat. Carry speed and be ready to skate.</li>
        <li>Turn on <i>Avoid drag lifts</i> and the planner prefers chairs and gondolas.</li>
        <li>Colors here follow the North American system: green circle, blue square, black diamond, double black. Dotted orange lines are glades or off-piste.</li>`],
      ["If you're late",`<li>Open the map and tap <b>🏠 Home</b>. It routes from where you are back to the village and flags any lift with a closing time.</li>
        <li>From the North Side or Versant Soleil you need a lift back over the summit to ski to the village. Head back before the last chairs.</li>
        <li>If you miss them, ask lift staff or patrol: the resort runs shuttles between the bases.</li>`]]
  }
};
(function(){
  let r=null;try{r=localStorage.getItem("msp-resort");}catch(e){}
  const m=location.hash.match(/resort=(\w+)/);if(m)r=m[1];
  if(!window.RESORTS[r]||!(window.RESORT_DATA&&RESORT_DATA[r]))r="matterhorn";
  window.RESORT=RESORTS[r];RESORT_DATA[r]();
  document.documentElement.dataset.resort=r;document.documentElement.classList.toggle("na",RESORT.scheme==="na");
})();
