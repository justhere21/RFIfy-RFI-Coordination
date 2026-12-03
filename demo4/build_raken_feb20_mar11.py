import csv, json, os
from datetime import date

PROJECT = "Lee-Whedon Memorial Library Expansion"
PNUM = "2025-008"
SOURCE = "Raken daily log PDFs (Christa CMA), printed 2026-10-20"
SUF = "2026-02-20_to_03-11"

def ts(u):
    d, t = u.split(" ")
    return f"{d}T{t}:00" + ("-04:00" if d >= "2026-03-08" else "-05:00")  # DST began 3/8

# date, weekday, temp low/high/avg, precip since midnight/2d/3d (in), humidity low/avg/high/dew,
# wind avg/max/gust, time observed, weather delay
W = [
("2026-02-20","Friday",31,43,37,0.12,0.13,0.61,69,87,97,33,15.6,24,48,"15:20","No"),
("2026-02-21","Saturday",30,32,31,0.00,0.12,0.13,88,90,93,29,14.4,21,35,"15:05","No"),
("2026-02-22","Sunday",28,33,30,0.07,0.07,0.19,84,91,98,28,4.7,8,17,"15:05","No"),
("2026-02-23","Monday",17,29,25,0.03,0.10,0.10,81,87,96,22,13.8,19,32,"14:55","No"),
("2026-02-24","Tuesday",12,24,17,0.00,0.03,0.10,61,72,86,9,11.4,18,30,"18:10","No"),
("2026-02-25","Wednesday",24,35,30,0.05,0.05,0.08,67,81,92,25,13.5,19,32,"19:20","No"),
("2026-02-26","Thursday",18,27,22,0.00,0.05,0.05,55,66,79,13,8.8,13,23,"18:00","No"),
("2026-02-27","Friday",16,44,32,0.00,0.00,0.05,49,63,84,21,9.0,15,25,"16:10","No"),
("2026-02-28","Saturday",24,46,38,0.01,0.01,0.01,54,63,73,26,13.6,17,28,"15:05","No"),
("2026-03-01","Sunday",14,24,19,0.01,0.01,0.01,52,67,89,10,8.8,14,24,"15:05","No"),
("2026-03-02","Monday",9,28,19,0.00,0.01,0.01,42,63,85,8,3.8,7,14,"16:20","No"),
("2026-03-03","Tuesday",21,37,30,0.00,0.00,0.01,63,79,98,25,4.6,6,13,"17:20","No"),
("2026-03-04","Wednesday",32,50,37,0.00,0.00,0.00,42,78,100,31,4.6,8,11,"16:00","No"),
("2026-03-05","Thursday",30,39,34,0.36,0.36,0.37,67,85,95,30,11.5,16,27,"16:35","No"),
("2026-03-06","Friday",28,52,37,0.05,0.42,0.42,84,93,98,35,7.6,11,25,"16:10","No"),
("2026-03-07","Saturday",54,70,60,0.17,0.22,0.59,62,79,95,53,15.0,23,37,"15:05","No"),
("2026-03-08","Sunday",38,55,44,0.00,0.17,0.22,43,69,87,35,18.8,27,38,"16:05","No"),
("2026-03-09","Monday",44,67,56,0.00,0.00,0.17,23,35,55,28,14.8,26,35,"10:05","No"),
("2026-03-10","Tuesday",48,63,58,0.00,0.00,0.00,33,66,94,46,9.1,12,27,"19:15","No"),
("2026-03-11","Wednesday",38,63,49,0.81,0.81,0.81,76,89,98,46,13.5,34,52,"01:10","No"),
]
WK = ["date","day_of_week","temp_low_f","temp_high_f","temp_avg_f",
 "precip_since_midnight_in","precip_since_2_days_ago_in","precip_since_3_days_ago_in",
 "humidity_low_pct","humidity_avg_pct","humidity_high_pct","dew_point_f",
 "wind_avg_mph","wind_max_mph","wind_gust_mph","time_observed","weather_delay"]

# log_date, line, work_log, workers, hours_each, total_hours, description, reference_number, updated (local time)
M = [
("2026-02-20",1,"Medina Library",3,2.0,6.0,"Verizon crew on site to remove National Grid pole blocking new entrance into parking lot.","7e7c079a-5efc-46bf-b637-17084c077c9d","2026-02-20 15:19"),
("2026-02-20",2,"Javen",2,8.0,16.0,"Site Supervision. #2: Laborer on site cleaning debris left from demolition crew. Begin spreading heat coil and blankets","8a79de3a-7e65-494b-99f4-3825a72e4fd7","2026-02-20 15:38"),
("2026-02-20",3,"Javen - RD Fetch",2,8.0,16.0,"Installing parapet clips and continued north end CFMF Framing","5a6c6162-b27d-4dc9-a00e-fe6e1a3ad21b","2026-02-20 15:47"),
("2026-02-20",4,"Javen - Milton Rents",1,1.0,1.0,"Delivery of glycol ground heater for Monday work","5217034f-372c-4080-a2e6-6af16fd74077","2026-02-20 15:44"),
("2026-02-23",1,"Javen",2,8.0,16.0,"1- Site Supervision. 2- Carpenter performing layout for glycol heat blankets, general labor work around site.","9c824d83-ada5-4202-9832-1c549079c2b7","2026-02-23 14:56"),
("2026-02-23",2,"Javen - RD Fetch",2,8.0,16.0,"Continue to Frame West End of Building.","34aa9598-db93-4985-a3c4-66bc86a0e0e5","2026-02-23 14:59"),
("2026-02-23",3,"TME",1,2.0,2.0,"Moved spoils to allow access to south side of site. Relocated machinery to back area of new parking lot. Assisted Javen in moving pallet of blankets to safe area away from construction activities.","b28d68b3-99ef-45e4-8f9d-bdbcb6906208","2026-02-23 15:03"),
("2026-02-24",1,"Javen",1,8.0,8.0,"Site Supervision","fad4b473-618d-43f4-8ea0-8b26d54176c2","2026-02-24 18:08"),
("2026-02-24",2,"Javen - RD Fetch",3,8.0,24.0,"Continue Framing and begun sheathing","c00ce379-7f72-4896-acb8-4382970ddb2a","2026-02-24 18:17"),
("2026-02-24",3,"Javen",1,8.0,8.0,"Carpenter - Begin box out of columns","490030ff-6649-428e-9f5d-fb4507dd63d8","2026-02-24 18:19"),
("2026-02-24",4,"Erie Electric",1,8.0,8.0,"Begin installing floor boxes","7a272700-d636-4f27-ac6d-d313e4607eb9","2026-02-24 18:20"),
("2026-02-25",1,"Erie Electric",2,8.0,16.0,"Installing floor boxes","b72a4caf-2968-4a31-b8ad-336c3313d240","2026-02-25 17:57"),
("2026-02-25",2,"Javen",1,8.0,8.0,"Carpenter performing column box out","579c2cc7-4136-4649-a737-6395ef8da27d","2026-02-25 17:56"),
("2026-02-25",3,"Javen",1,8.0,8.0,"Site Supervision","82ddfb9a-d9c2-49b9-80c4-9930e9f745f5","2026-02-25 17:54"),
("2026-02-26",1,"Javen",1,8.0,8.0,"Site Supervision","becb9e60-b358-46e6-a3da-5adf733df84b","2026-02-26 17:59"),
("2026-02-26",2,"Javen",1,8.0,8.0,"Carpentry and general labor","7db08e03-8af5-4482-9762-6f9fe9e92683","2026-02-26 18:01"),
("2026-02-26",3,"Javen-Residential Steel",4,8.0,32.0,"Delivered and erected galvanized steel for canopy. Steel installed on roof for mechanical supports","d448ba37-178e-44cd-91ba-671186b8ebd8","2026-02-26 18:04"),
("2026-02-26",4,"Erie Electric",3,8.0,24.0,"Continue installation of electrical floor boxes","44712b26-b1e3-4dbd-a855-9c5f17f54ab8","2026-02-26 18:05"),
("2026-02-27",1,"Javen",1,8.0,8.0,"Site Supervision","1414f77b-cc7b-497a-85c6-b0eabc1d3b49","2026-02-27 16:11"),
("2026-02-27",2,"Javen",3,8.0,24.0,"Begin Removing Roof coping cap blocking. Installed ground heater and blankets","9fe55dc1-d610-4f36-9eb5-30596fce4d4f","2026-02-27 16:16"),
("2026-02-27",3,"Javen-Residential Steel",2,8.0,16.0,"Installed clips and crossbars for jamb posts. Installed roof steel supports","629df653-26e7-457e-ac74-0959ee889dba","2026-02-27 16:22"),
("2026-02-27",4,"Erie Electric",3,8.0,24.0,"Continue working on Floor Box Installation.","21467a5a-bc94-47e8-9ca9-07a0fc28fb54","2026-02-27 16:47"),
("2026-02-27",5,"LMC",2,8.0,16.0,"Repair damaged pipes caused by Javen subcontractors. Installed roof hydrant and roof vent following coordination with mechanical contractor","f1f5b7bf-ce7d-4ceb-8a9b-5bce782776a2","2026-02-27 16:51"),
("2026-03-02",1,"Javen",1,8.0,8.0,"Site Supervision","10de9460-f1e5-4252-b6cc-1a4bb5e32c84","2026-03-02 16:21"),
("2026-03-02",2,"Javen-Residential Steel",2,8.0,16.0,"Continued work on roof steel supports. Found RTU roof curb installed in wrong location. McGrain Mechanical contacted and emailed photos","950cde7b-182b-43a8-bf44-8dcac37e3aeb","2026-03-02 16:24"),
("2026-03-02",3,"Javen",2,8.0,16.0,"Continue demolition on existing west parapet.","11cf21fd-ab13-44a5-852a-fc4183b329de","2026-03-02 16:25"),
("2026-03-02",4,"Erie Electric",2,8.0,16.0,"Finished last electrical box installation. Furnished and installed clean stone and sand to assist Javen by alleviating the risk of damaging conduits during building pad restoration and tamping in preparation for slab pour.","17fb6a3f-95ed-4f7b-83f3-61015e45b817","2026-03-02 16:37"),
("2026-03-03",1,"Javen",1,8.0,8.0,"Site Supervision","c390abe2-0ea8-4785-92e1-067ba1072492","2026-03-03 17:22"),
("2026-03-03",2,"Javen",2,8.0,16.0,"Concrete finishing with laborer","91cb5395-fe06-4f28-8e0b-876cd3376678","2026-03-03 17:24"),
("2026-03-03",3,"Javen - RD Fetch",2,8.0,16.0,"Continue CFMF framing on west and south sides","a7514931-fe9c-4e03-8e7a-848387e511a0","2026-03-03 17:26"),
("2026-03-03",4,"Erie Electric",1,4.0,4.0,"Walk thru Library in preparation of temporary electric to storage Verdi's. Discussed using power from roof floodlight.","d42ccf34-3ef4-4696-84e0-5f6c756e6ee4","2026-03-03 17:29"),
("2026-03-04",1,"Javen",1,8.0,8.0,"Site Supervision","5e16e649-6089-4f17-88c4-ef5d9384cb8c","2026-03-04 16:02"),
("2026-03-04",2,"Javen",2,8.0,16.0,"Remove heat blankets and heating coils. Prepare site for re-grading","b4f87ee7-8c34-4cd4-85ab-bea2aa1ca5ab","2026-03-04 16:05"),
("2026-03-04",3,"Javen-Residential Steel",2,8.0,16.0,"Final welds on canopy steel","83297873-5ec1-447f-9bba-e9944ff028a6","2026-03-04 16:07"),
("2026-03-04",4,"Javen - RD Fetch",2,8.0,16.0,"Continue framing on south side","87d27c8e-e7da-41df-bbc8-19c519602078","2026-03-04 16:08"),
("2026-03-04",5,"Erie Electric",1,8.0,8.0,"Running conduit within ceiling of existing building","50be6bb6-6a09-4e38-be88-7e1e3ca073eb","2026-03-04 16:09"),
("2026-03-04",6,"McGrain Mechanical",2,1.5,3.0,"Moved roof curb that was inadvertently placed in wrong location","46a94db3-7f3b-40c2-a058-4d3c8dc367d7","2026-03-04 16:11"),
("2026-03-05",1,"Javen",1,8.0,8.0,"Site Supervision","177700f4-fa3a-4ff2-97ba-9e4ff336b128","2026-03-05 16:34"),
("2026-03-05",2,"Javen",2,8.0,16.0,"Carpenter and Laborer general maintenance in preparation for slab framing and pour","c0f24bd3-0209-4e3f-83fe-132d678f6c86","2026-03-05 16:35"),
("2026-03-05",3,"Javen - RD Fetch",3,8.0,24.0,"Continue framing south side","c06d821c-5ea6-429d-90dd-d5f249929033","2026-03-05 16:37"),
("2026-03-05",4,"Erie Electric",1,4.0,4.0,"Final run of wire for temporary electric to feed the storage units in 3 Weeks.","b0e1b289-a553-46e5-8d5d-593471166fa9","2026-03-05 16:38"),
("2026-03-06",1,"Javen",1,8.0,8.0,"Site Supervision","68bd13a8-d061-4266-b8e9-96eb02c3445d","2026-03-08 17:09"),
("2026-03-06",2,"Javen-Residential Steel",4,8.0,32.0,"Finish welding and installing final roof structural framing.","29047c12-bf60-49fa-9f74-cc72a77a423d","2026-03-08 17:12"),
("2026-03-06",3,"Javen - RD Fetch",2,8.0,16.0,"Sheathing and installing framing clips along south and east end of addition","1c248a94-72f8-48c2-a256-7fd21ba4bf39","2026-03-08 17:16"),
("2026-03-06",4,"Javen - RMG",1,4.0,4.0,"Mobilized equipment on site and accepted delivery of roofing materials","ed181f78-9c21-4e22-b871-4ebf958da104","2026-03-08 17:17"),
("2026-03-06",5,"Erie Electric",2,6.0,12.0,"Install temp lighting and finish conduit run within existing building","a95173fd-06ed-452f-b380-3ba85913848c","2026-03-08 17:19"),
("2026-03-06",6,"McGrain Mechanical",3,8.0,24.0,"Started installing hangers and fin tube throughout new addition .","3b066cd2-6735-42c4-9ec3-cc2b3b83bb39","2026-03-08 17:22"),
("2026-03-09",1,"Javen",1,8.0,8.0,"Site Supervision","440f23da-9c6c-4ec3-b992-4b4ab243171d","2026-03-10 10:06"),
("2026-03-09",2,"Javen - RD Fetch",2,4.0,8.0,"Continue sheathing as far as they can go.","5cf3b2b0-3c96-47c8-86ae-206c8078b1ac","2026-03-10 10:08"),
("2026-03-09",3,"Javen - RMG",10,10.0,100.0,"Install roof, insulation, membrane","e60356b3-ac67-4b21-b2f8-ed6e3f66dfee","2026-03-10 10:18"),
("2026-03-10",1,"Javen",1,8.0,8.0,"Site Supervision","aff47712-9d29-4f1a-9c12-1710c37ea83b","2026-03-10 19:13"),
("2026-03-10",2,"Javen",2,8.0,16.0,"Demo cornice at north end per ASI","9e0a3022-e44f-494f-b9be-41363e6b32fd","2026-03-10 19:16"),
("2026-03-10",3,"Javen - Newfane",4,8.0,32.0,"Regrade site","8e898519-aee6-4c30-b12a-f262bd6b1ea5","2026-03-10 19:20"),
("2026-03-10",4,"Javen - NRenergy",2,8.0,16.0,"Begin insulation install.","651f182f-9f31-44d2-9cd7-1b2872a509d9","2026-03-10 19:23"),
("2026-03-10",5,"Javen - RMG",8,8.0,64.0,"Continue roof install","00ae7a39-76ef-4752-a081-ee43ba4a2d91","2026-03-10 19:25"),
("2026-03-11",1,"Javen",2,8.0,16.0,"Site Supervision. Carpenter on site to finish cornice demo and site cleanup","4d78281c-09b0-47cd-ab27-57e2ed4cb8c7","2026-03-12 01:09"),
("2026-03-11",2,"LMC",2,8.0,16.0,"Boxed out plumbing and capped pipes in anticipation of slab pour. COR work: Recommended Camera inspection of all plumbing lines prior to slab pour was performed after approval from owner.","4248b793-7115-46f9-b3f2-05a9bd4597ba","2026-03-12 01:13"),
]
MK = ["date","line_no","work_log","workers","hours_each","total_hours","description","reference_number","updated_at"]

# log_date, reference_number, description, issue_flag, updated (local time)
N = [
("2026-02-25","21d9da49-05f7-4b34-b7eb-cff5020c6885","Photos of pad after steel erection","No","2026-02-25 18:01"),
("2026-02-25","81402347-4849-46af-869d-d36cb37a0d32","Quille Hughes (Passero) and Ryan Goodwin (RMG Roofing) were on site this morning to review existing conditions associated with the resolution of RFI's 27, 28 and 32.","No","2026-02-25 18:00"),
("2026-02-27","44b35240-c019-4962-b291-c99d64f29500","Looked into roof discussion regarding mechanical rail installation. Signed T&M ticket for LMC to repair broken pipes caused by Javen subcontractors.","No","2026-02-27 16:56"),
("2026-02-27","44b35240-c019-4962-b291-c99d64f29500","Looked into roof discussion regarding mechanical rail installation","No","2026-02-27 16:54"),
("2026-03-02","752fce55-4ac7-4714-921a-fdf306b0510b","Photos of debris still on site following Javen's Demolition of cornice 3 months ago","No","2026-03-02 16:39"),
("2026-03-03","1d9a03e5-7c8d-4199-a880-c279e177ebcc","Email sent to Javen outlining concern of Steel installation being somewhat askew","No","2026-03-03 17:49"),
("2026-03-04","ee13906e-44f0-489a-8ee4-bd8bc7edce4c","PM Meeting","No","2026-03-04 16:11"),
("2026-03-09","757b5e49-699b-44d0-ba72-11317f162fd2","Note: For record- Javen's subs have removed fencing, caused site ruts with equipment, removed catch basin safety barrel.","No","2026-03-10 10:23"),
]
NK = ["date","reference_number","description","issue_flag","updated_at"]

# Candidate coordination events from log text. None is a confirmed RFI.
# id, topic, date, record type, reference, summary, related id, rfi_status
NO = "no RFI record provided"
E = [
("EV-10","utility_pole_disconnect","2026-02-20","work_log","7e7c079a-5efc-46bf-b637-17084c077c9d","Verizon crew on site to remove National Grid pole blocking new parking lot entrance","EV-04",NO),
("EV-11","rfi_27_28_32","2026-02-25","note","81402347-4849-46af-869d-d36cb37a0d32","Passero and RMG Roofing on site to review existing conditions tied to resolution of RFIs 27, 28 and 32","","RFI numbers 27, 28, 32 named in log; RFI records not provided"),
("EV-12","cornice","2026-03-02","note","752fce55-4ac7-4714-921a-fdf306b0510b","Photos of debris left after Javen's cornice demolition ('3 months ago' per note)","EV-02",NO),
("EV-13","cornice","2026-03-10","work_log","9e0a3022-e44f-494f-b9be-41363e6b32fd","Demo cornice at north end per ASI","EV-12","ASI named in log; ASI record not provided"),
("EV-14","cornice","2026-03-11","work_log","4d78281c-09b0-47cd-ab27-57e2ed4cb8c7","Carpenter on site to finish cornice demo and site cleanup","EV-13",NO),
("EV-15","rtu_curb_location","2026-03-02","work_log","950cde7b-182b-43a8-bf44-8dcac37e3aeb","Found RTU roof curb installed in wrong location; McGrain contacted and emailed photos","EV-06",NO),
("EV-16","rtu_curb_location","2026-03-04","work_log","46a94db3-7f3b-40c2-a058-4d3c8dc367d7","McGrain moved roof curb inadvertently placed in wrong location","EV-15",NO),
("EV-17","plumbing_cor","2026-03-11","work_log","4248b793-7115-46f9-b3f2-05a9bd4597ba","COR work: camera inspection of all plumbing lines before slab pour, after owner approval (log does not say it is the same pipe as the earlier break)","EV-23","COR named in log; COR record not provided"),
("EV-18","steel_alignment","2026-03-03","note","1d9a03e5-7c8d-4199-a880-c279e177ebcc","Email to Javen about concern that steel installation is somewhat askew","",NO),
("EV-19","temp_electric_storage","2026-03-03","work_log","d42ccf34-3ef4-4696-84e0-5f6c756e6ee4","Walk-through to plan temporary electric to storage units; discussed power from roof floodlight","",NO),
("EV-20","temp_electric_storage","2026-03-05","work_log","b0e1b289-a553-46e5-8d5d-593471166fa9","Final wire run for temporary electric to feed storage units in 3 weeks","EV-19",NO),
("EV-21","site_condition_note","2026-03-09","note","757b5e49-699b-44d0-ba72-11317f162fd2","For-the-record note: Javen's subs removed fencing, caused ruts, removed catch basin safety barrel","",NO),
("EV-22","broken_pipe","2026-02-27","work_log","f1f5b7bf-ce7d-4ceb-8a9b-5bce782776a2","LMC repairing damaged pipes caused by Javen subcontractors","EV-07",NO),
("EV-23","broken_pipe","2026-02-27","note","44b35240-c019-4962-b291-c99d64f29500","Signed T&M ticket for LMC to repair broken pipes caused by Javen subcontractors","EV-22","T&M ticket named in log; ticket not provided"),
("EV-24","roof_mechanical_supports","2026-02-26","work_log","d448ba37-178e-44cd-91ba-671186b8ebd8","Steel installed on roof for mechanical supports","",NO),
("EV-25","roof_mechanical_supports","2026-02-27","note","44b35240-c019-4962-b291-c99d64f29500","Looked into roof discussion regarding mechanical rail installation","EV-24",NO),
]
EK = ["event_id","topic","event_date","source_record_type","reference_number","summary","related_event_id","days_since_related","rfi_status"]
EVDATE = {"EV-02":"2026-02-11","EV-03":"2026-02-10","EV-04":"2026-02-19","EV-06":"2026-02-12","EV-07":"2026-02-18"}
for e in E: EVDATE[e[0]] = e[2]

# Named project documents found in the log text (first RFI numbers in the data)
R = [
("RM-01","2026-02-25","note","81402347-4849-46af-869d-d36cb37a0d32","RFI","27","Existing-conditions review with Passero and RMG Roofing tied to resolution"),
("RM-02","2026-02-25","note","81402347-4849-46af-869d-d36cb37a0d32","RFI","28","Existing-conditions review with Passero and RMG Roofing tied to resolution"),
("RM-03","2026-02-25","note","81402347-4849-46af-869d-d36cb37a0d32","RFI","32","Existing-conditions review with Passero and RMG Roofing tied to resolution"),
("RM-04","2026-03-10","work_log","9e0a3022-e44f-494f-b9be-41363e6b32fd","ASI","","Demo cornice at north end per ASI (number not given)"),
("RM-05","2026-03-11","work_log","4248b793-7115-46f9-b3f2-05a9bd4597ba","COR","","Camera inspection of plumbing lines performed after owner approval (number not given)"),
("RM-06","2026-02-27","note","44b35240-c019-4962-b291-c99d64f29500","T&M ticket","","Signed T&M ticket for LMC to repair broken pipes (number not given)"),
]
RK = ["mention_id","log_date","source_record_type","reference_number","document_type","identifier","context","document_record_provided"]

work = [dict(zip(MK,(d,l,w,n,h,t,desc,ref,ts(u)))) for d,l,w,n,h,t,desc,ref,u in M]
notes = [dict(zip(NK,(d,ref,desc,fl,ts(u)))) for d,ref,desc,fl,u in N]
events = []
for i,t,d,rt,ref,s,rel,st in E:
    days = (date.fromisoformat(d) - date.fromisoformat(EVDATE[rel])).days if rel else ""
    events.append(dict(zip(EK,(i,t,d,rt,ref,s,rel,days,st))))
mentions = [dict(zip(RK, r + ("no",))) for r in R]

PRINTED = {"2026-02-20":(8,39),"2026-02-23":(5,34),"2026-02-24":(6,48),"2026-02-25":(4,32),
 "2026-02-26":(9,72),"2026-02-27":(11,88),"2026-03-02":(7,56),"2026-03-03":(6,44),
 "2026-03-04":(10,67),"2026-03-05":(7,52),"2026-03-06":(13,96),"2026-03-09":(13,116),
 "2026-03-10":(17,136),"2026-03-11":(4,32)}
days, bad = [], 0
for row in W:
    r = dict(zip(WK,row))
    ws = [x for x in work if x["date"] == r["date"]]
    r["manpower_workers"] = sum(x["workers"] for x in ws)
    r["manpower_hours"] = sum(x["total_hours"] for x in ws)
    r["work_log_entries"] = len(ws)
    if r["date"] in PRINTED and PRINTED[r["date"]] != (r["manpower_workers"], r["manpower_hours"]):
        bad += 1; print("MISMATCH", r["date"], PRINTED[r["date"]], r["manpower_workers"], r["manpower_hours"])
    days.append(r)

def wcsv(name, keys, rows):
    with open(f"demo4/{name}", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=keys); w.writeheader(); w.writerows(rows)
def rcsv(name):
    p = f"demo4/{name}"
    return list(csv.DictReader(open(p))) if os.path.exists(p) else []

wcsv(f"raken_daily_weather_{SUF}.csv", list(days[0].keys()), days)
wcsv(f"raken_work_logs_{SUF}.csv", MK, work)
wcsv(f"raken_notes_{SUF}.csv", NK, notes)
wcsv(f"coordination_events_{SUF}.csv", EK, events)
wcsv(f"rfi_mentions_{SUF}.csv", RK, mentions)

nested = [dict(d, work_logs=[x for x in work if x["date"]==d["date"]],
                  notes=[x for x in notes if x["date"]==d["date"]]) for d in days]
json.dump({"project":PROJECT,"project_number":PNUM,"source":SOURCE,"daily_logs":nested,
           "coordination_events":events,"rfi_mentions":mentions},
          open(f"demo4/raken_daily_logs_{SUF}.json","w"), indent=2)

s, itg, num = {"type":"string"}, {"type":"integer"}, {"type":"number"}
json.dump({"$schema":"http://json-schema.org/draft-07/schema#","title":"RFIMentions","type":"object",
 "properties":{"rfi_mentions":{"type":"array","items":{"type":"object","properties":{
  "mention_id":s,"log_date":{"type":"string","format":"date"},
  "source_record_type":{"type":"string","enum":["work_log","note"]},"reference_number":s,
  "document_type":{"type":"string","enum":["RFI","ASI","COR","T&M ticket"]},
  "identifier":s,"context":s,"document_record_provided":{"type":"string","enum":["yes","no"]}},
  "required":["mention_id","log_date","document_type"]}}}},
 open("demo4/rfi_mentions_schema.json","w"), indent=2)

# ---- merge with Jan 31 - Feb 19 files if present ----
def key_ev(r): return int(r["event_id"][3:])
for base, newrows, sk in [
  ("raken_daily_weather", days, lambda r: r["date"]),
  ("raken_work_logs", work, lambda r: (r["date"], int(r["line_no"]))),
  ("raken_notes", notes, lambda r: (r["date"], r["updated_at"])),
  ("coordination_events", events, key_ev)]:
    old = rcsv(f"{base}_2026-02.csv")
    allrows = sorted(old + [{k: str(v) for k,v in r.items()} for r in newrows], key=sk)
    wcsv(f"{base}_all.csv", list(newrows[0].keys()), allrows)
oldj = f"demo4/raken_daily_logs_2026-02.json"
if os.path.exists(oldj):
    o = json.load(open(oldj))
    json.dump({"project":PROJECT,"project_number":PNUM,"source":SOURCE,
      "daily_logs": o["daily_logs"] + nested,
      "coordination_events": o["coordination_events"] + events,
      "rfi_mentions": mentions}, open("demo4/raken_daily_logs_all.json","w"), indent=2)
    print("merged with earlier Jan 31 - Feb 19 files")
else:
    print("earlier Jan 31 - Feb 19 files not found; wrote only the new batch plus *_all copies of it")

print("days:", len(days), "| work logs:", len(work), "| notes:", len(notes),
      "| events:", len(events), "| rfi mentions:", len(mentions), "| manpower mismatches:", bad)
