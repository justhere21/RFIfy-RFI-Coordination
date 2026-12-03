import csv, json

PROJECT = "Lee-Whedon Memorial Library Expansion"
PNUM = "2025-008"
SOURCE = "Raken daily log PDFs (Christa CMA), printed 2026-10-20"

# date, weekday, temp low/high/avg, precip since midnight / 2 days ago / 3 days ago (in),
# humidity low/avg/high/dew, wind avg/max/gust, time observed, weather delay
W = [
("2026-01-31","Saturday",8,12,9,0.00,0.01,0.01,67,77,86,4,7.7,11,16,"15:05","No"),
("2026-02-01","Sunday",6,14,9,0.00,0.00,0.01,70,79,88,5,9.5,14,21,"15:05","No"),
("2026-02-02","Monday",5,23,14,0.00,0.00,0.00,60,76,90,7,8.4,13,23,"16:55","No"),
("2026-02-03","Tuesday",15,26,22,0.00,0.00,0.00,71,80,88,16,11.5,17,26,"18:45","No"),
("2026-02-04","Wednesday",8,21,14,0.00,0.00,0.00,63,80,91,9,9.0,12,20,"17:30","No"),
("2026-02-05","Thursday",10,21,15,0.00,0.00,0.00,65,80,88,10,6.9,9,16,"15:50","No"),
("2026-02-06","Friday",9,24,18,0.01,0.01,0.01,72,81,90,14,11.4,26,38,"15:25","No"),
("2026-02-07","Saturday",-2,13,2,0.01,0.02,0.02,69,75,83,-3,18.1,25,36,"15:05","No"),
("2026-02-08","Sunday",-1,5,1,0.01,0.02,0.03,61,74,83,-4,9.3,13,26,"15:05","No"),
("2026-02-09","Monday",-5,18,7,0.00,0.01,0.02,45,64,81,-2,4.8,6,12,"15:25","No"),
("2026-02-10","Tuesday",12,40,29,0.03,0.03,0.04,53,69,87,20,7.4,15,24,"15:45","No"),
("2026-02-11","Wednesday",25,32,29,0.00,0.03,0.03,70,80,90,23,17.2,23,32,"16:15","No"),
("2026-02-12","Thursday",20,25,22,0.01,0.01,0.04,68,78,87,17,11.6,14,26,"15:00","No"),
("2026-02-13","Friday",16,28,22,0.01,0.02,0.02,60,73,90,15,10.9,16,27,"15:45","No"),
("2026-02-14","Saturday",24,34,30,0.00,0.01,0.02,71,80,92,25,7.3,13,24,"15:05","No"),
("2026-02-15","Sunday",20,37,28,0.00,0.00,0.01,66,84,96,24,7.5,11,22,"15:05","No"),
("2026-02-16","Monday",21,40,31,0.00,0.00,0.00,77,88,95,28,4.8,9,21,"16:25","No"),
("2026-02-17","Tuesday",32,41,37,0.00,0.00,0.00,78,94,100,36,8.1,14,25,"17:40","No"),
("2026-02-18","Wednesday",29,34,32,0.47,0.47,0.47,93,95,100,31,12.8,18,30,"22:45","No"),
("2026-02-19","Thursday",28,38,33,0.01,0.49,0.49,87,93,99,31,9.3,12,24,"20:35","No"),
]
WK = ["date","day_of_week","temp_low_f","temp_high_f","temp_avg_f",
 "precip_since_midnight_in","precip_since_2_days_ago_in","precip_since_3_days_ago_in",
 "humidity_low_pct","humidity_avg_pct","humidity_high_pct","dew_point_f",
 "wind_avg_mph","wind_max_mph","wind_gust_mph","time_observed","weather_delay"]

# date, line, work_log, workers, hours_each, total_hours, description, reference_number, updated_time (EST)
M = [
("2026-02-02",1,"Javen",1,8.0,8.0,"Site Supervision","981856a1-f5de-4185-a5e8-e9cd4ee95435","16:55"),
("2026-02-02",2,"Javen-Residential Steel",4,8.0,32.0,"Double crew continuing installation of beams","fbf59e7b-d4a5-40fc-a274-aa2c14d8a322","16:58"),
("2026-02-02",3,"Medina Library",4,8.0,32.0,"Continue with carting library collection.","4cf915f1-0727-4dd6-8ff5-5ec4b9921c08","16:59"),
("2026-02-03",1,"Javen",1,8.0,8.0,"Site Supervision. Verify existing roof assembly for expansion joint detail.","46e91ede-d04f-4130-b137-7611cb4c62cf","18:45"),
("2026-02-03",2,"Erie Electric",2,3.0,6.0,"On site visit to layout and coordinate installation of floor boxes.","ff811744-4e91-48f5-befe-24e98f7a2a9d","18:48"),
("2026-02-03",3,"Medina Library",2,8.0,16.0,"Atlas moving on site carting library book collection","8bab0e88-8bb0-4223-802b-136b75d9ac04","18:49"),
("2026-02-03",4,"Javen-Residential Steel",3,8.0,24.0,"Plumb and bolt all steel","c4144d20-fb4e-46d3-a555-bda6e2fce9c6","18:47"),
("2026-02-04",1,"Javen",1,8.0,8.0,"Site Supervision","56e3560d-0e7b-4871-9aef-6f88db50419c","17:30"),
("2026-02-04",2,"Javen-Residential Steel",2,8.0,16.0,"Finish plumb and Begin Frames for Steel Deck. Steel Deck and Frames Delivered to site two days early.","7b081ed0-bdbd-4408-9eb9-bbdb1013ed97","17:42"),
("2026-02-05",1,"Javen",1,8.0,8.0,"Site Supervision","3b231430-995d-4384-b4a5-581beef96179","15:50"),
("2026-02-05",2,"Javen-Residential Steel",2,8.0,16.0,"Began Installing steel decking 2 days ahead of schedule.","73479424-7659-4da2-b02d-01a274620db6","16:11"),
("2026-02-06",1,"Javen",1,8.0,8.0,"Site Supervision","fd04db22-1e3a-4d0a-9f90-7076149baaa2","15:26"),
("2026-02-06",2,"Javen-Residential Steel",2,8.0,16.0,"Continue Steel Edging and Laying Steel Decking. Fall Back and Finish Welding and Tacking Sheets","4bebc876-43e5-434e-bf40-b8f7cabc0e47","15:33"),
("2026-02-09",1,"Javen",1,8.0,8.0,"Site Supervision","6e204cfc-6488-4129-9310-f6284c5b9e06","15:25"),
("2026-02-09",2,"Javen-Residential Steel",3,8.0,24.0,"Continue with Steel Deck Installation. 66% complete.","0e9f0b31-0f01-43f5-a497-38acf8f7ba0a","15:27"),
("2026-02-10",1,"Javen",1,6.0,6.0,"Site Supervision. Went home sick","80cc0b6a-ae66-4d12-a415-adbd6540f5de","15:44"),
("2026-02-10",2,"Javen-Residential Steel",4,8.0,32.0,"Completed Steel Deck Install. Welders working on installed deck. Will finalize installation tomorrow.","66a82023-1aab-4308-8a01-f784a908b51e","15:54"),
("2026-02-10",3,"Medina Library",1,1.0,1.0,"Verizon on Site to Evaluate Disconnect of Service at Utility Pole planned to be removed. Verizon representative indicated that he will need to dispatch a work crew. Expected within one week.","e724cbe8-615c-4015-a5b8-f2156cd264bb","16:00"),
("2026-02-11",1,"Javen",1,8.0,8.0,"Site Supervision","7856096e-79a2-4caf-be7a-bc5b302ebabe","16:16"),
("2026-02-11",2,"Javen-Residential Steel",1,6.0,6.0,"Tightening of Steel Deck Bolts. Inspect Welds on Steel Deck","306c1759-ba17-443d-80ed-eef9a055d962","16:17"),
("2026-02-11",3,"LMC",1,4.0,4.0,"Roof Penetrations for Roof Drains","2dab40bb-6c28-438a-b0bf-2a4b0ecd1a99","16:19"),
("2026-02-12",1,"Javen",1,8.0,8.0,"Site Supervision","e1e21ec4-d624-4b7b-b1db-48c7790f9376","15:02"),
("2026-02-12",2,"McGrain Mechanical",2,6.0,12.0,"Mechanical Roof Penetrations and Installation of Curbs","d54e1722-fd65-4c3e-84d4-42baea89dc0b","15:07"),
("2026-02-13",1,"Javen",1,8.0,8.0,"Site Supervision","1010b277-02c3-47ac-b236-5eaabbc2c40f","15:46"),
("2026-02-13",2,"Javen - RD Fetch",2,6.0,12.0,"Framing Layout, Setup and Coordination","bf27942b-013b-405c-8f87-f598818949c5","16:22"),
("2026-02-16",1,"Javen",1,8.0,8.0,"Site Supervision","284b5046-756d-413d-906b-861bda384c5b","16:28"),
("2026-02-16",2,"Javen - RD Fetch",3,8.0,24.0,"Continue CFMF mainly on the North Side","93d14266-1b7c-4066-8867-7b5ad6d31e80","16:32"),
("2026-02-17",1,"Javen",1,8.0,8.0,"Site Supervision","9d29581b-b51d-4455-baf6-9ecba0d0ed3e","17:40"),
("2026-02-17",2,"Javen - RD Fetch",3,8.0,24.0,"Completed North Side Framing","597d3ae9-0dfe-4e7a-a315-718796560b69","17:42"),
("2026-02-18",1,"Javen",1,8.0,8.0,"Site Supervision","ecad791e-e6e0-4a47-9697-8c79fd242755","22:47"),
("2026-02-18",2,"LMC",2,8.0,16.0,"Re-graded the entire south side of the building site including the southwest corner. Identified broken pipe to CM that was discovered on 2/11/2026.","2822b60a-ab65-4c78-ae4b-f4493187ff67","22:58"),
("2026-02-19",1,"Javen",1,8.0,8.0,"Site supervision. Partially Removed spoils from SW corner.","9adb3676-865f-453a-85db-3fd98e043bfc","20:37"),
]
MK = ["date","line_no","work_log","workers","hours_each","total_hours","description","reference_number","updated_at"]

# date, reference_number, description, issue_flag, updated_time (EST)
N = [
("2026-02-04","ec57aa5a-b69c463d-b937-e65b829a1576","PM Meeting","No","17:43"),
("2026-02-11","bc1396a1-ccdb4947-9630-0c8674f8f95a","PM Meeting. After meeting discussion regarding Fiberglass Cornice and Expansion Joint","No","16:20"),
("2026-02-18","ecd2d713-7e87-45e9-a16d-637adb76190b","PM Meeting today","No","22:53"),
("2026-02-19","5571db2c-f21f4d5e-8af5-5f926d099d4b","Waited on Spectrum to disconnect line from pole that is scheduled to be removed. At 5:30 pm Crew still was not at job site. Photos of line to be removed under Javen's Log.","No","20:40"),
]
NK = ["date","reference_number","description","issue_flag","updated_at"]

# Topics that appear in more than one record. These are CANDIDATE coordination
# events taken from the log text. None of them is a confirmed RFI.
E = [
("EV-01","expansion_joint","2026-02-03","work_log","46e91ede-d04f-4130-b137-7611cb4c62cf","Verify existing roof assembly for expansion joint detail","",""),
("EV-02","expansion_joint","2026-02-11","note","bc1396a1-ccdb4947-9630-0c8674f8f95a","PM meeting discussion on fiberglass cornice and expansion joint","EV-01",8),
("EV-03","utility_pole_disconnect","2026-02-10","work_log","e724cbe8-615c-4015-a5b8-f2156cd264bb","Verizon on site; crew expected within one week","",""),
("EV-04","utility_pole_disconnect","2026-02-19","note","5571db2c-f21f4d5e-8af5-5f926d099d4b","Waited on Spectrum; crew not on site at 5:30 pm","EV-03",9),
("EV-05","roof_penetrations","2026-02-11","work_log","2dab40bb-6c28-438a-b0bf-2a4b0ecd1a99","LMC roof penetrations for roof drains","",""),
("EV-06","roof_penetrations","2026-02-12","work_log","d54e1722-fd65-4c3e-84d4-42baea89dc0b","McGrain mechanical roof penetrations and curbs","EV-05",1),
("EV-07","broken_pipe","2026-02-18","work_log","2822b60a-ab65-4c78-ae4b-f4493187ff67","Identified broken pipe to CM, said to be discovered 2/11/2026","",""),
("EV-08","steel_deck_schedule","2026-02-04","work_log","7b081ed0-bdbd-4408-9eb9-bbdb1013ed97","Steel deck and frames delivered two days early","",""),
("EV-09","steel_deck_schedule","2026-02-05","work_log","73479424-7659-4da2-b02d-01a274620db6","Began steel decking 2 days ahead of schedule","EV-08",1),
]
EK = ["event_id","topic","event_date","source_record_type","reference_number","summary","related_event_id","days_since_related","rfi_status"]

def ts(d, t): return f"{d}T{t}:00-05:00"   # all logs show EST

work = [dict(zip(MK, (d,l,w,n,h,t,desc,ref,ts(d,u)))) for d,l,w,n,h,t,desc,ref,u in M]
notes = [dict(zip(NK, (d,ref,desc,fl,ts(d,u)))) for d,ref,desc,fl,u in N]
events = []
for e in E:
    r = dict(zip(EK[:-1], e)); r["rfi_status"] = "no RFI record provided"
    events.append(r)

# printed daily manpower totals from the PDFs (workers, hours) for checking
PRINTED = {"2026-02-02":(9,72),"2026-02-03":(8,54),"2026-02-04":(3,24),"2026-02-05":(3,24),
 "2026-02-06":(3,24),"2026-02-09":(4,32),"2026-02-10":(6,39),"2026-02-11":(3,18),
 "2026-02-12":(3,20),"2026-02-13":(3,20),"2026-02-16":(4,32),"2026-02-17":(4,32),
 "2026-02-18":(3,24),"2026-02-19":(1,8)}

days = []
bad = 0
for row in W:
    r = dict(zip(WK, row))
    ws = [x for x in work if x["date"] == r["date"]]
    r["manpower_workers"] = sum(x["workers"] for x in ws)
    r["manpower_hours"] = sum(x["total_hours"] for x in ws)
    r["work_log_entries"] = len(ws)
    if r["date"] in PRINTED and PRINTED[r["date"]] != (r["manpower_workers"], r["manpower_hours"]):
        bad += 1; print("MISMATCH", r["date"], PRINTED[r["date"]], r["manpower_workers"], r["manpower_hours"])
    days.append(r)

def write_csv(name, keys, rows):
    with open(f"demo4/{name}", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=keys); w.writeheader(); w.writerows(rows)

write_csv("raken_daily_weather_2026-02.csv", list(days[0].keys()), days)
write_csv("raken_work_logs_2026-02.csv", MK, work)
write_csv("raken_notes_2026-02.csv", NK, notes)
write_csv("coordination_events_2026-02.csv", EK, events)

json.dump({"project": PROJECT, "project_number": PNUM, "source": SOURCE,
  "daily_logs": [dict(d, work_logs=[x for x in work if x["date"]==d["date"]],
                      notes=[x for x in notes if x["date"]==d["date"]]) for d in days],
  "coordination_events": events},
  open("demo4/raken_daily_logs_2026-02.json","w"), indent=2)

num, integer, s = {"type":"number"}, {"type":"integer"}, {"type":"string"}
json.dump({"$schema":"http://json-schema.org/draft-07/schema#","title":"RakenDailyLogs","type":"object",
 "properties":{"project":s,"project_number":s,"source":s,
  "daily_logs":{"type":"array","items":{"type":"object",
    "properties":{"date":{"type":"string","format":"date"},"day_of_week":s,
     "temp_low_f":integer,"temp_high_f":integer,"temp_avg_f":integer,
     "precip_since_midnight_in":num,"precip_since_2_days_ago_in":num,"precip_since_3_days_ago_in":num,
     "humidity_low_pct":integer,"humidity_avg_pct":integer,"humidity_high_pct":integer,"dew_point_f":integer,
     "wind_avg_mph":num,"wind_max_mph":integer,"wind_gust_mph":integer,
     "time_observed":s,"weather_delay":{"type":"string","enum":["Yes","No"]},
     "manpower_workers":integer,"manpower_hours":num,"work_log_entries":integer,
     "work_logs":{"type":"array","items":{"type":"object","properties":{
        "line_no":integer,"work_log":s,"workers":integer,"hours_each":num,"total_hours":num,
        "description":s,"reference_number":s,"updated_at":{"type":"string","format":"date-time"}},
        "required":["work_log","reference_number"]}},
     "notes":{"type":"array","items":{"type":"object","properties":{
        "reference_number":s,"description":s,"issue_flag":s,"updated_at":{"type":"string","format":"date-time"}}}}},
    "required":["date","temp_low_f","temp_high_f","weather_delay"]}},
  "coordination_events":{"type":"array","items":{"type":"object","properties":{
    "event_id":s,"topic":s,"event_date":{"type":"string","format":"date"},
    "source_record_type":{"type":"string","enum":["work_log","note"]},
    "reference_number":s,"summary":s,"related_event_id":s,"days_since_related":{"type":["integer","string"]},
    "rfi_status":s}}}}},
 open("demo4/raken_daily_logs_schema.json","w"), indent=2)

print("days:", len(days), "| work log entries:", len(work), "| notes:", len(notes),
      "| events:", len(events), "| manpower mismatches:", bad)
