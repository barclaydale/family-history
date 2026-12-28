/* The Contradictions page (restructure.html).
   questions: { id, topic, q, tip, sides: [{ says, docs: [[document, what it says, slide number]], missing }], pages }. No sides: an open question.
     A statement marked "!" in evidence.js or places.js points here with q, and says what disagrees in c.
   answered: questions the family has settled: { id, q, answer, docs }. */
window.FH = window.FH || {};
window.FH.questions = [
{"id":"robert-lieutenant","topic":"War service","q":"When did Captain Robert first become a 2nd Lieutenant?","tip":"January 8 may be the day the newspaper printed it, not the day of his rank. The state roll gives no date.","sides":[{"says":"January 1863","docs":[[5489,"Library card for a Sentinel item, January 8, 1863"],["deck","Gives January 8, 1863",13],[2351,"Family log gives January 8, 1863"],[2061,"Reference list gives January 8, 1863"]]},{"says":"November 14, 1862","docs":[[1808,"Roster gives his rank from November 14, 1862"]]}],"pages":["person.html?id=robert-edward-mueller-captain","story.html?id=captain-robert"]},
{"id":"comet-start","topic":"Comet Club","q":"Did the Comet Club begin in 1882 or 1883?","sides":[{"says":"1882","docs":[[846,"1909 newspaper: club organized in 1882"],[856,"1910 newspaper: baseball club organized in 1882"],[795,"Comet Club history: formed in 1882"],["deck","Slides: 1882",31]]},{"says":"1883","docs":[[356,"Typed club history: baseball club organized in 1883"],[854,"January 1910 newspaper: 27th anniversary, pointing to about 1883"]]}],"pages":["story.html?id=comet-club"]},
{"id":"comet-hall","topic":"Comet Club","q":"Where in Milwaukee were the Comet Club's rooms?","tip":"The club may have moved, so more than one can be right.","sides":[{"says":"Third and Chestnut","docs":[[832,"1899 newspaper: moved into the bank building there"],[356,"Typed club history: headquarters at 3rd and Chestnut"],[795,"Comet Club history: Third and Chestnut"],["deck","Slides: hall at 3rd and Chestnut",33]]},{"says":"Third and State","docs":[[855,"1910 newspaper gives the society’s address as Third and State"]]},{"says":"Third and Vliet","docs":[[367,"Bob Sr. remembered rooms over a bank there"],[2222,"Another copy of Bob Sr.'s account"]]}],"pages":["story.html?id=comet-club","place.html?id=comet-club-hall"]},
{"id":"comet-lake-home","topic":"Comet Club","q":"When did the Comet Club get its place on Pewaukee Lake?","sides":[{"says":"1895","docs":[[846,"1909 newspaper: purchased its summer home in 1895"],[1901,"Annie: the property was purchased in 1895"],["deck","Slides: around 1895",33],[795,"Comet Club history gives both 1895 and 1893"]]},{"says":"1893","docs":[[856,"1910 newspaper: summer home built in 1893"],[795,"Comet Club history gives both 1895 and 1893"]]}],"pages":["story.html?id=comet-club","place.html?id=comet-club-pewaukee"]},
{"id":"julie-car-steering","topic":"Other","q":"What was Julie not used to in the car he crashed?","tip":"The car may have had both. The Sentinel (no. 2249) says the cars met nearly head-on; the slides and John’s notes say the passenger door was hit.","sides":[{"says":"Automatic transmission","docs":[["deck","Slides: not used to automatic steering; car had automatic transmission",76],[2350,"John’s notes: Gen drove automatic, Julie a stick shift"]]},{"says":"Power steering","docs":[[1908,"Jim: it had power steering, which he wasn’t used to"],[1910,"John: Gen’s car had power steering, so it over-steered"]]}],"pages":["person.html?id=julius-theodore-mueller","story.html?id=julie-accident"]},
{"id":"polio-visits","topic":"Other","q":"How often did EH visit Shirley in the hospital?","sides":[{"says":"Often","docs":[["deck","Slides: could visit any time, and often did",54],[1915,"Interview notes: visited quite often in the three weeks"],[1901,"Annie: he got to come in more often"],[1886,"Outline: he could visit more than her parents"]]},{"says":"Once","docs":[[2350,"Family stories: EH came to visit one time"]]}],"pages":["person.html?id=shirley-louise-mueller","person.html?id=eh-mueller","story.html?id=shirley-polio"]}
];
window.FH.answered = [
{"id":"william-rank","q":"Was JF William a sergeant or a private in the Civil War?","answer":"A sergeant. Military records are taken as more accurate than the Soldiers Home records.","docs":[2153,2351,["deck",11],2151]},
{"id":"william-trade","q":"What was JF William’s trade?","answer":"Likely all three during his life: grain dealer, laborer and carpenter.","docs":[["deck",18],2180,2351,2151,2187,2188]},
{"id":"engraving-founder","q":"Who started Mueller Engraving in 1948?","answer":"Julie and Ed. Julie owned 66 percent of the stock and Ed 33. Helen did not own stock.","docs":[["deck",75],1641,2248,2351,1623,1629,2353,1886,1672,2310]},
{"id":"beaver-lake-house-built","q":"When was the Beaver Lake house built?","answer":"None of those. More likely built by John Angus around 1900, from property records.","docs":[2859,2310,1909,1911,124,59]},
{"id":"ken-campaigns","q":"Was Ken Ebmeier in the Battle of the Bulge?","answer":"Yes, with the Ninth Armored Division. The family says other documents support this; copies would be good to add.","docs":[2294,1389,1386]},
{"id":"bob-1939","q":"Which Bob is standing in the yard at Pewaukee in the 1939 picture?","answer":"Bob Sr.","docs":[3776]},
{"id":"eh-birth","q":"Was EH born on the farm or at 561 3rd Street in Milwaukee?","answer":"561 3rd Street.","docs":[2199,["deck",23]]},
{"id":"helena-birth","q":"Was Helena born in 1841 or 1834?","answer":"1841.","docs":[2335,2102,2103]},
{"id":"carl-death","q":"On what day in 1863 did Carl die?","answer":"May 10, by church records. A copy of the church record would be good to add.","docs":[["deck",4],2070,237]},
{"id":"bob-sr-wedding","q":"Did Bob Sr. and Holly marry on September 19 or October 19, 1929?","answer":"September 19.","docs":[2351,3831,5093]},
{"id":"bob-sr-death","q":"On what day in 1987 did Bob Sr. die?","answer":"January 18.","docs":[1915,["deck",4],2348]},
{"id":"julie-wedding","q":"Were Julie and Genevieve married on November 30 or December 30, 1957?","answer":"November 30.","docs":["deck",1915,2351,1629,1903]},
{"id":"betty-name","q":"Was Betty’s family name Burgess or Doty?","answer":"Burgess.","docs":[2351,2243]},
{"id":"dentinger-photo","q":"Is the man holding the baby in the 1920 picture Uncle Charlie or Alfred Dentinger?","answer":"Alfred C. (Charles) Dentinger, who also went by Charles. Not Uncle Charlie Mueller.","docs":[3623,"deck"]},
{"id":"memmel-photo","q":"Is the waterfront picture of Anna and George Memmel from their wedding day in 1959?","answer":"No. They married in 1959, but it is not a wedding picture.","docs":["deck"]},
{"id":"polio-lake","q":"Was Shirley at EH’s own lake place on Labor Day weekend 1937, not the Comet Club?","answer":"Yes. It was not the Comet Club.","docs":[2351,1906,2350]},
{"id":"belgium","q":"Was the picture of Julie on the Army motorcycle taken in Belgium?","answer":"Yes.","docs":[3742]},
{"id":"pewaukee-spot","q":"Was the family’s Pewaukee house of 1930 to 1945 on Woodland Drive?","answer":"No. The slides give W278 N2433 Prospect.","docs":["deck",1687,3264]},
{"id":"gertrude-son","q":"Did Gertrude and Henry Poetz have a son named Frederick?","answer":"Yes.","docs":[2351,1509,["deck",29]]},
{"id":"jeanne-husband","q":"Was Jeanne’s husband John Schommer or Robert Schommer?","answer":"Both: John Robert Schommer.","docs":[2351,2348]},
{"id":"keepsakes","q":"Who has the swords and the carved corner shelf now?","answer":"They are with the Ebmeier family.","docs":[1047,1932]},
{"id":"helen-helena","q":"Was the midwife called Helen or Helena?","answer":"Her name was Frances Helena, but she went by Helen. All of these are the same person.","docs":[376,2335,2103]},
{"id":"name-spellings","q":"Which spellings are right: Suzie or Susie, Hollie or Holly, Neil or Neal?","answer":"Suzie, Holly and Neal.","docs":[2219,3807,888]},
{"id":"jack-or-gene","q":"Was Eugene Ebel called Jack or Gene?","answer":"Both. Jack when he was young, Gene when he was older.","docs":[2799,2676]},
{"id":"christiane","q":"Who was Christiane, 22, who sailed with the family in 1842?","answer":"The family does not know. If a record turns up, highlight her name on the arrival story and add a note.","docs":[2068]},
{"id":"carl-birth","q":"Was Carl, the first Mueller to come over, born in 1789 or 1791?","answer":"1789.","docs":[["deck",4],2351,2068,2092,2093,2061]},
{"id":"elisabeth-birth","q":"When was Elisabeth Elgner, Carl’s wife, born?","answer":"August 4, 1799.","docs":[["deck",4],2351,2061,2353,1915,2068]},
{"id":"agnes-death","q":"Did Agnes, Captain Robert’s widow, die in November 1931 or in 1932?","answer":"November 30, 1931, from Find a Grave.","docs":[2168,["deck",4],2351]},
{"id":"eddie-cause","q":"What did EH's little son Eddie die of in 1894?","answer":"Measles and croup. His mother, Minnie, is the one who died of tuberculosis.","docs":[2351,2350,["deck",23]]},
{"id":"anna-death","q":"When did Anna die?","answer":"October 29, 1973.","docs":[["deck",25],2351,2348,1915,1901,1886]},
{"id":"henry-poetz-death","q":"How long after his 1919 wedding did Henry Poetz die?","answer":"He died on July 18, 1927, by his death record.","docs":[["deck",29],1509,2351]},
{"id":"robert-julius-birth","q":"When was EH's brother Robert Julius born?","answer":"September 6, 1868, from the Wisconsin birth index.","docs":[["deck",4],2351,2348,2061,17,2115]},
{"id":"amanda-death","q":"Is May 11, 1932 the day Amanda died or the day she was buried?","answer":"The day she was buried.","docs":[2112,2061,["deck",4],2351,2348]},
{"id":"john-saxer-birth","q":"When was John Saxer born?","answer":"March 30, 1867.","docs":[2335,2351,861,815]},
{"id":"fredericka-birth","q":"What year was Fredericka Stroebe, August’s wife, born?","answer":"June 11, 1833.","docs":[["deck",4],2351,2125,922,2148]},
{"id":"august-children","q":"Did August and Fredericka have six children or seven?","answer":"Seven. One had died before the 1870 census.","docs":[2351,2125,2186,922]},
{"id":"circle-name","q":"Was the Julius Mueller Circle named to honor Julius, or his widow Helen?","answer":"Julius. Circles were created to honor a veteran.","docs":[2122,286,2486]},
{"id":"eh-anna-wedding","q":"On what day in September 1901 did EH and Anna marry in Michigan?","answer":"September 1, from the marriage record.","docs":[287,["deck",23],2351,2352,1901]},
{"id":"andrew-mother","q":"Was the mother of Andrew Dietrich, Anna's half-brother, Louise Grieme or Louise Grinne?","answer":"Probably both, because some records were hard to read or written down wrong. The site uses Grieme.","docs":[1864,2351,["deck",27]]},
{"id":"kilroy-children","q":"How many children did Julius and Agness Kilroy have?","answer":"Fourteen, from Ancestry.","docs":[2348,376]},
{"id":"elenora-birth","q":"In what year was EH's sister Elenora born?","answer":"1875, from her birth record.","docs":[["deck",4],2351,3624,2102,2061]},
{"id":"charles-henry-birth","q":"Was EH's brother Charles Henry born in 1877 or 1878?","answer":"April 1878, from his birth record.","docs":[2102,["deck",4],2351,2061]},
{"id":"mary-helen-birth","q":"Was EH's sister Helen born on September 3 or September 4, 1883?","answer":"September 4, from her birth record.","docs":[["deck",4],2351,2061,2210]},
{"id":"linda-death","q":"On what day in August 1987 did Linda die?","answer":"August 29, from Find a Grave.","docs":[1915,2351]}
];
