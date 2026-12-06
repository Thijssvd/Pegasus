import { YCOLORS } from "../constants.js";
import { sopApplies } from "../lib/schedule.js";
import { Store, state, yachtById } from "../store.js";

export function buildAreas(){
  const list = [];
  const A = (yachtId,name,group,spec) => list.push({ id:"a_"+yachtId+"_"+list.length, yachtId, name, group, spec:spec||"", note:"", photos:[] });

  A("ytl","Main saloon","Guest","");
  A("ytl","Guest pantry","Guest","");
  A("ytl","Crew mess","Crew","");
  A("ytl","Owner's suite","Guest","Study, bedroom and bathroom");
  A("ytl","Bridge","Common","");
  A("ytl","Main deck head","Guest","");
  A("ytl","Cabin starboard aft","Guest","1 double + 1 single bed, bathroom");
  A("ytl","Cabin port aft","Guest","3 single beds, bathroom");
  A("ytl","Cabin starboard forward","Guest","3 single beds, bathroom");
  A("ytl","Cabin port forward","Guest","3 single beds, bathroom");
  A("ytl","Crew cabin port","Crew","");
  A("ytl","Crew cabin starboard","Crew","");
  A("ytl","Crew cabin forward","Crew","");

  A("journey","Main saloon","Guest","");
  A("journey","Study","Guest","");
  A("journey","Bridge","Common","");
  A("journey","Dining room & day head","Guest","");
  A("journey","Crew mess & galley","Crew","");
  A("journey","Crew mess pantry","Crew","");
  A("journey","Forward cabin","Guest","Double + single bed, bathroom, walk-in closet");
  A("journey","Cabin port forward","Guest","2 single beds, bathroom");
  A("journey","Cabin starboard forward","Guest","2 single beds, bathroom");
  A("journey","Cabin port aft","Guest","2 single beds, bathroom");
  A("journey","Cabin starboard aft","Guest","2 single beds");
  A("journey","Aft master cabin","Guest","Double bed, bathroom, walk-in closet");
  A("journey","Crew cabin starboard aft","Crew","");
  A("journey","Crew cabin port aft","Crew","");
  A("journey","Crew cabin starboard forward","Crew","");
  A("journey","Crew cabin port forward","Crew","");
  A("journey","Crew bath / day head","Crew","");

  A("alexa","Doghouse","Common","");
  A("alexa","Galley","Crew","");
  A("alexa","Captain's cabin & bathroom","Crew","");
  A("alexa","Main saloon","Guest","");
  A("alexa","Cabin port aft","Guest","2 singles (can convert to double), bathroom");
  A("alexa","Cabin port forward","Guest","2 singles (can convert to double), bathroom");
  A("alexa","Master cabin","Guest","Double bed, bathroom");
  A("alexa","Cabin starboard forward","Guest","2 singles + pullout (3 pax), bathroom");
  A("alexa","Port crew cabin","Crew","2 single bunk beds");
  A("alexa","Crew bathroom","Crew","");
  A("alexa","Forward crew mess / cabin","Crew","2 single bunk beds");

  return list;
}

export function ensureAreasState(){
  if(!Array.isArray(state.areas) || !state.areas.length) state.areas = buildAreas();
  for(const a of state.areas){
    if(!Array.isArray(a.photos)) a.photos = [];
    if(typeof a.note !== "string") a.note = "";
  }
  const stray = state.areas.filter(a=>a.yachtId==="journey" && a.name==="Journey" && String(a.id).indexOf("a_journey_")===0);
  if(stray.length){
    const ids = stray.map(a=>a.id);
    state.tasks.forEach(t=>{ if(t.areaId && ids.indexOf(t.areaId)>=0) t.areaId = null; });
    state.sops.forEach(s=>{ if(s.areaId && ids.indexOf(s.areaId)>=0) s.areaId = null; });
    state.findings.forEach(f=>{ if(f.areaId && ids.indexOf(f.areaId)>=0) f.areaId = null; });
    state.areas = state.areas.filter(a=>ids.indexOf(a.id)<0);
  }
}

export function normalizeSopsAndTasks(){
  if(!Array.isArray(state.workOrders)) state.workOrders = [];
  if(!state.readiness || typeof state.readiness !== "object") state.readiness = {};
  if(!Array.isArray(state.templates) || !state.templates.length) state.templates = defaultChecklistTemplates();
  if(!Array.isArray(state.checklists)) state.checklists = [];
  if(!Array.isArray(state.readinessTemplate) || !state.readinessTemplate.length) state.readinessTemplate = defaultReadinessItems();
  if(!state.assistant) state.assistant = {messages:[], settings:{provider:"mock", model:"", key:""}};
  if(!Array.isArray(state.assistant.messages)) state.assistant.messages = [];
  if(!state.assistant.settings) state.assistant.settings = {provider:"mock", model:"", key:""};
  for(const y of state.yachts){ if(!y.status) y.status = "in-guests"; if(typeof y.nextArrival !== "string") y.nextArrival = ""; }
  for(const s of state.sops){
    if(!s.scope){
      if(s.title==="Guest Cabin Deep Clean" || s.title==="Turn & Rotate Mattresses" || s.title==="Bedding Air & Flip") s.scope = "guestCabin";
      else s.scope = "yacht";
    }
    if(!s.when){
      if(s.title==="Guest Cabin Deep Clean" || s.title==="Bedding Air & Flip") s.when = "in";
      else if(s.title==="Turn & Rotate Mattresses" || s.title==="Protective Covers & Cushions In") s.when = "off";
      else s.when = "always";
    }
    if(!Array.isArray(s.days)) s.days = [];
    if(typeof s.time !== "string") s.time = "";
    if(s.requiresApproval === undefined) s.requiresApproval = false;
  }
  if(!state.sops.some(s=>s.title==="Crew Cabin Clean & Inspect")){
    state.sops.push({id:"s_crew_cabin_inspect",yachtId:"all",title:"Crew Cabin Clean & Inspect",category:"Crew Cabins",freq:"weekly",anchor:5,dur:45,scope:"crewCabin",when:"always",steps:["Strip and remake bunks to standard","Vacuum floor and under bunks","Dust surfaces, lockers and shelves","Check storage and personal effects are secure","Check for leaks, damp or mould","Report damage or maintenance issues"],materials:"Vacuum, cloths, interior cleaner",safety:"Respect crew belongings; report, don't move valuables."});
  }
  if(!state.sops.some(s=>s.title==="Daily walkthrough")){
    state.sops.push({id:"s_walkthrough",yachtId:"all",title:"Daily walkthrough",category:"Other",freq:"daily",anchor:null,dur:20,scope:"yacht",when:"always",time:"09:00",steps:["Walk all interior spaces","Check for leaks, damp and smells","Check lights, AC and dehumidifiers","Check hatches, doors and security","Log any finding with a photo"],materials:"",safety:"",requiresApproval:false});
  }
  if(!Array.isArray(state.tasks)) state.tasks = [];
  for(const t of state.tasks){
    if(t.approvalStatus === undefined) t.approvalStatus = "none";
    if(t.requiresApproval === undefined) t.requiresApproval = false;
    if(t.startedAt === undefined) t.startedAt = null;
    if(t.actualMins === undefined) t.actualMins = null;
    if(t.source === undefined) t.source = t.sopId ? "sop" : "manual";
    if(t.dueAt === undefined) t.dueAt = null;
  }
  state.tasks = state.tasks.filter(t=>{
    if(!t.sopId) return true;
    const s = state.sops.find(x=>x.id===t.sopId);
    if(!s) return true;
    const scoped = !!s.areaId || (s.scope && s.scope!=="yacht");
    if(scoped && !t.areaId && t.status!=="done") return false;
    const ty = yachtById(t.yachtId);
    if(ty && t.status!=="done" && !sopApplies(s,ty)) return false;
    return true;
  });
}

export function defaultReadinessItems(){ return ["Cabins set to standard","Welcome amenities & toiletries placed","Wine/champagne chilled, glassware set","Fresh flowers arranged","Lighting & cabin temperature set","Final walkthrough & sign-off"]; }

export function defaultChecklistTemplates(){
  return [
    {id:"tpl_owner_arrival",name:"Owner arrival",kind:"owner_arrival",yachtId:null,active:true,items:["All cabins made up to owner standard","Owner's preferred pillows and bedding in place","Toiletries and amenities restocked to owner preferences","Fresh flowers in saloon and master cabin","Wine, champagne and soft drinks chilled","Glassware polished and set","Lighting scenes and cabin temperature set","Welcome card and towels placed","Final walkthrough of all guest areas"]},
    {id:"tpl_owner_departure",name:"Owner departure",kind:"owner_departure",yachtId:null,active:true,items:["Check all cabins for left items","Strip beds and send linen to laundry","Record consumables used","Clean and secure all guest areas","Report any damage or defects","Switch boat to no-guests routines"]},
    {id:"tpl_charter_turnover",name:"Charter turnover",kind:"charter_turnover",yachtId:null,active:true,items:["Check cabins for guest belongings","Strip all beds, towels and robes","Deep clean heads and showers","Vacuum and spot-clean carpets and upholstery","Restock amenities and minibar","Inventory check: glassware, china, silver","Log damages for APA / deposit","Make up cabins for next guests","Final inspection by manager"]},
    {id:"tpl_rental_changeover",name:"Rental changeover",kind:"rental_changeover",yachtId:null,active:true,items:["Check-out inspection: damages and missing items","Strip beds and towels; bag for laundry","Clean heads, galley and saloon","Empty fridge and bins","Restock amenities, coffee and water","Make beds with fresh linen","Set welcome pack and house manual","Photos of finished cabins","Lock-up and key box check"]}
  ];
}

export function seed(){
  const sops = [];
  const S = (yachtId,title,cat,freq,anchor,dur,steps,mats,safety,scope)=>sops.push({id:"s"+String(sops.length+1).padStart(2,"0"),yachtId,title,category:cat,freq,anchor,dur,steps,materials:mats||"",safety:safety||"",scope:scope||"yacht"});
  S("all","Guest Cabin Deep Clean","Guest Areas","weekly",1,90,["Strip and bag bed linen for laundry","Dust headboards, side tables, lamps and shelves","Clean mirrors and interior glass","Vacuum floors, under beds and behind curtains","Wipe switches, handles and remotes","Check under-bed storage for dust or mould","Report damage, stains or missing items"],"Vacuum, microfibre cloths, interior cleaner, glass cleaner","Lift mattresses with two people; mind fingers under beds.","guestCabin");
  S("all","Wood Joinery Dust & Oil","Wood & Leather","biweekly",2,90,["Dust all joinery top-to-bottom","Clean finger marks with a damp cloth","Apply teak/wood oil sparingly in the grain direction","Buff off excess with a dry cloth","Check edges and handles for wear"],"Wood oil, microfibre cloths, soft brush","Ventilate the area; oily rags to the metal bin, never piled.");
  S("all","Leather Upholstery Clean & Condition","Wood & Leather","biweekly",3,60,["Vacuum leather surfaces with a soft brush head","Wipe with a pH-neutral leather cleaner","Dry fully, then apply conditioner in thin coats","Buff with a clean dry cloth","Check seams and piping for cracks"],"Leather cleaner, conditioner, soft cloths","Test cleaner on a hidden patch first.");
  S("all","Carpets Vacuum & Spot Clean","Carpets & Upholstery","weekly",4,120,["Vacuum all carpeted areas edge to edge","Spot-clean marks with approved carpet solution","Card up pile where matted","Check under furniture and rugs","Note any stubborn stains for the manager"],"Vacuum, carpet spotter, cloths, brush","Do not over-wet; dry with airflow to prevent mildew.");
  S("all","Upholstery Vacuum & Brush","Carpets & Upholstery","weekly",5,60,["Vacuum sofas, chairs and cushions","Brush fabric in one direction","Flip and rotate loose cushions","Check for stains and crumbs in seams","Report wear or tears"],"Vacuum with upholstery head, soft brush","");
  S("all","Heads Deep Clean","Heads","weekly",3,60,["Clean and disinfect basins, taps and surrounds","Descale shower screens and heads","Clean mirrors and chrome","Scrub grout and silicone","Empty and clean bins","Restock paper and amenities"],"Bathroom cleaner, descaler, disinfectant, cloths","Never mix cleaning chemicals; wear gloves.");
  S("all","Galley Deep Clean","Galley","weekly",2,90,["Degrease all surfaces and splashbacks","Clean and disinfect sinks and taps","Wipe cupboard fronts and handles","Clean microwave inside and out","Mop and sanitise the floor","Empty bins and sanitise the bin area"],"Degreaser, disinfectant, cloths, mop","Keep chemicals away from food; label spray bottles.");
  S("all","Fridge & Freezer Defrost/Clean","Galley","monthly",5,90,["Empty contents and check dates","Switch off and allow to defrost","Wash shelves and drawers, dry fully","Sanitise interior walls and seals","Restock neatly and label open items","Log temperatures after restart"],"Food-safe sanitiser, cloths, trays","Keep food cold in cool boxes; do not refreeze thawed food.");
  S("all","Oven, Hob & Extractor Detail","Galley","monthly",12,60,["Remove and soak oven racks","Degrease oven interior and door glass","Clean hob rings and burners","Degrease extractor filters","Reassemble and test"],"Oven degreaser, gloves, cloths","Ventilate; degreaser is caustic.");
  S("all","Launder & Store Linen","Laundry & Linen","weekly",1,120,["Sort linen by colour and type","Wash, dry and fold to standard","Check for stains and damage; set aside for repair","Restock cabin and storage shelves","Rotate oldest stock to the front","Log any shortages"],"Detergent, softener, iron","Follow care labels; separate guest linen.");
  S("all","Turn & Rotate Mattresses","Guest Areas","monthly",20,90,["Strip bedding","Turn and rotate each mattress per schedule","Vacuum mattress surface and sides","Check for stains, mites or damage","Remake beds to standard"],"Vacuum, mattress protector","Two people per mattress; mind cabin ceilings.","guestCabin");
  S("all","Silver, China & Glass Inventory","Silver & China","monthly",15,120,["Count silver, china and glass against the inventory list","Polish silver and inspect for tarnish","Check glass and china for chips or cracks","Remove damaged items and log them","Restock and re-protect in storage"],"Silver polish, soft cloths, inventory sheet","Handle glass carefully; dispose of chips safely.");
  S("all","Consumables Inventory & Restock","Inventory","monthly",1,60,["Count cleaning supplies and consumables","Compare to par levels","List items to order with quantities","Restock lockers and label shelves","Flag anything running low"],"Inventory sheet, labels","Store chemicals in the designated locker.");
  S("all","Dehumidifier Empty & Clean","Protection","weekly",6,30,["Empty water tanks in all units","Wipe tanks and grilles","Check filters and clean if needed","Confirm units are running","Note any units not collecting water"],"Cloths, water container","Unplug before cleaning.");
  S("all","Curtains & Blinds Dust","Guest Areas","monthly",8,60,["Dust blinds slat by slat","Vacuum curtains with a brush head","Check tracks and cords operate freely","Spot-clean marks","Report any damage"],"Vacuum brush head, duster","Support curtains when vacuuming.");
  S("all","AC Vents & Filters Clean","Protection","monthly",18,60,["Remove vent grilles and filters","Wash filters and dry fully","Wipe grilles and surrounds","Refit and confirm airflow","Note any mould or musty smell"],"Cloths, mild detergent","Switch off AC before removing filters.");
  S("all","Interior Windows & Mirrors","Guest Areas","weekly",6,60,["Clean interior glass and mirrors","Wipe frames and sills","Remove marks and fingerprints","Check seals and blinds","Report condensation or leaks"],"Glass cleaner, squeegee, cloths","");
  S("all","Pest Check & Trap Refresh","Protection","monthly",25,30,["Inspect traps and bait stations","Replace where needed","Check pantry, lockers and bilges for signs","Log findings","Report activity to the manager"],"Gloves, spare traps","Handle traps with gloves; dispose per policy.");
  S("all","Stainless & Brass Polish","Wood & Leather","biweekly",4,60,["Wipe metal surfaces clean","Apply polish sparingly","Buff to a streak-free shine","Polish handles, rails and fittings","Check for corrosion"],"Metal polish, soft cloths","");
  S("all","Bedding Air & Flip","Laundry & Linen","biweekly",2,45,["Air bedding and pillows in dry weather","Flip and rotate pillows","Check for stains and odour","Replace protectors if needed","Remake to standard"],"","","guestCabin");
  S("all","Crew Cabin Clean & Inspect","Crew Cabins","weekly",5,45,["Strip and remake bunks to standard","Vacuum floor and under bunks","Dust surfaces, lockers and shelves","Check storage and personal effects are secure","Check for leaks, damp or mould","Report damage or maintenance issues"],"Vacuum, cloths, interior cleaner","Respect crew belongings; report, don't move valuables.","crewCabin");
  S("all","Daily walkthrough","Other","daily",null,20,["Walk all interior spaces","Check for leaks, damp and smells","Check lights, AC and dehumidifiers","Check hatches, doors and security","Log any finding with a photo"],"","");
  S("all","Damage Report & Photos","Other","weekly",5,45,["Walk all interior spaces","Photograph any damage or wear","Log location, description and urgency","Send report to the manager","Flag safety issues immediately"],"Phone/camera, report sheet","");
  S("all","Protective Covers & Cushions In","Protection","once",null,90,["Bring exterior cushions and covers inside","Clean and dry before storing","Store in a dry, ventilated space","Check for mould before storage","Note any items needing repair"],"Cloths, storage space","");
  S("journey","Spa / Sauna Area Clean","Guest Areas","monthly",10,60,["Clean sauna benches and walls","Descale steam room and shower","Sanitise surfaces and drains","Check heater and controls","Restock towels and amenities"],"Sauna cleaner, descaler, cloths","Do not apply water directly to heater elements.");
  S("alexa","Staircase & Brass Rail Polish","Wood & Leather","weekly",5,45,["Dust staircase joinery and spindles","Polish brass handrail and fittings","Clean stair treads and edges","Check handrail fixings","Report loose parts"],"Brass polish, cloths","Secure footing on stairs.");
  S("ytl","Owner Suite Detail","Guest Areas","weekly",4,60,["Dust and detail all owner suite surfaces","Clean ensuite to standard","Vacuum and check carpets","Restock amenities","Check wardrobe and drawers","Report anything out of place"],"Interior cleaner, cloths, vacuum","Respect owner privacy and belongings.");

  for(const s of sops){
    if(s.title==="Guest Cabin Deep Clean" || s.title==="Bedding Air & Flip") s.when = "in";
    else if(s.title==="Turn & Rotate Mattresses" || s.title==="Protective Covers & Cushions In") s.when = "off";
    else s.when = "always";
  }

  const crew = [
    {id:"c0",name:"You",role:"Manager"},
    {id:"c1",name:"Crew 1",role:"Interior"},
    {id:"c2",name:"Crew 2",role:"Interior"}
  ];
  return {
    yachts:[
      {id:"ytl",name:"YTL Princess",color:YCOLORS[0],status:"in-guests",baseStatus:"in_season",guestsAboard:true,nextArrival:""},
      {id:"journey",name:"The Journey",color:YCOLORS[1],status:"in-guests",baseStatus:"in_season",guestsAboard:true,nextArrival:""},
      {id:"alexa",name:"Alexa",color:YCOLORS[2],status:"in-guests",baseStatus:"in_season",guestsAboard:true,nextArrival:""}
    ],
    crew, sops, tasks:[], meta:{lastExport:null}, trips:[], leave:[], comments:[],
    templates:defaultChecklistTemplates(), checklists:[],
    watchRoster:{}, walks:{}, findings:[], areas:buildAreas(),
    workOrders:[], readiness:{}, readinessTemplate:defaultReadinessItems(),
    watchDuties:[], watchDutyDone:{}, deletedTaskIds:{},
    assistant:{messages:[], settings:{provider:"mock", model:"", key:""}}
  };
}
