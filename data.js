// Fictional demonstration data — never real student identities.
window.ROOMIZ_CANDIDATES = [
 {id:"alex",name:"Alex K.",housing:"dorm",sleep:"early",clean:5,noise:1,study:"room",guests:"rarely",budget:0,bio:"Early riser, tidy and focused on school."},
 {id:"jordan",name:"Jordan M.",housing:"dorm",sleep:"standard",clean:4,noise:2,study:"room",guests:"sometimes",budget:0,bio:"Enjoys a quiet room and occasional friends."},
 {id:"sam",name:"Sam N.",housing:"dorm",sleep:"standard",clean:3,noise:2,study:"flexible",guests:"rarely",budget:0,bio:"Flexible schedule and mostly quiet evenings."},
 {id:"taylor",name:"Taylor R.",housing:"dorm",sleep:"late",clean:3,noise:4,study:"outside",guests:"often",budget:0,bio:"Social and active in campus organizations."},
 {id:"morgan",name:"Morgan L.",housing:"dorm",sleep:"early",clean:4,noise:1,study:"room",guests:"rarely",budget:0,bio:"Likes keeping a consistent morning routine."},
 {id:"riley",name:"Riley P.",housing:"apartment",sleep:"standard",clean:4,noise:2,study:"room",guests:"sometimes",budget:950,bio:"Quiet apartment, organized shared spaces."},
 {id:"casey",name:"Casey D.",housing:"apartment",sleep:"late",clean:3,noise:3,study:"flexible",guests:"sometimes",budget:1200,bio:"Independent student with a flexible routine."},
 {id:"avery",name:"Avery S.",housing:"apartment",sleep:"early",clean:5,noise:1,study:"outside",guests:"rarely",budget:1500,bio:"Very tidy, early riser, quiet household."},
 {id:"quinn",name:"Quinn J.",housing:"apartment",sleep:"standard",clean:3,noise:2,study:"room",guests:"rarely",budget:950,bio:"Laid-back with a preference for low noise."},
 {id:"blake",name:"Blake T.",housing:"apartment",sleep:"late",clean:2,noise:4,study:"outside",guests:"often",budget:1200,bio:"Social student looking for shared housing."}
];
// Fictional outside candidates for the internal "Found elsewhere" tab.
// Handles and links are made up (example.com), never copied from real posts.
// Blank lifestyle answers are unknown, which shows the limited-info scoring.
window.ROOMIZ_OUTSIDE_SAMPLES = [
 {id:"out-sample-1",handle:"u/sam_n_sample",source:"reddit",link:"https://example.com/sample/reddit-post-1",school:"UCR (admitted, fall 2027)",moveIn:"2027-09-23",budget:"",housing:"dorm",location:"Any residence hall",sleep:"standard",clean:"3",noise:"2",study:"flexible",guests:"rarely",notes:"Posted that they're quiet in the evenings and flexible about study space.",foundOn:"2026-11-04",status:"responded",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-2",handle:"Priya V. (sample)",source:"admitted-group",link:"https://example.com/sample/admitted-group-post-2",school:"UCR (admitted, fall 2027)",moveIn:"2027-09-24",budget:"",housing:"dorm",location:"",sleep:"early",clean:"5",noise:"",study:"room",guests:"",notes:"Early riser looking for a tidy roommate.",foundOn:"2026-11-18",status:"reached-out",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-3",handle:"Marcus T. (sample)",source:"facebook",link:"https://example.com/sample/facebook-post-3",school:"UCR",moveIn:"2027-09-01",budget:1100,housing:"apartment",location:"Near campus, walkable",sleep:"late",clean:"",noise:"",study:"",guests:"often",notes:"Looking to fill a 2-bedroom near campus.",foundOn:"2026-12-01",status:"not-contacted",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-4",handle:"Dana K. (sample)",source:"candidate-pool",link:"",school:"UCR",moveIn:"2027-08-25",budget:1300,housing:"either",location:"Riverside, close to a bus line",sleep:"standard",clean:"4",noise:"2",study:"room",guests:"sometimes",notes:"Filled in our interest form last cycle and asked to be considered again.",foundOn:"2026-10-12",status:"responded",basis:"direct",linkedUserId:null,linkedAt:null},
 {id:"out-sample-5",handle:"u/hall_hunter_sample",source:"reddit",link:"https://example.com/sample/reddit-post-5",school:"",moveIn:"",budget:"",housing:"",location:"",sleep:"",clean:"",noise:"1",study:"",guests:"",notes:"Only said they need a quiet room.",foundOn:"2026-12-06",status:"not-contacted",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-6",handle:"Lee W. (sample)",source:"admitted-group",link:"https://example.com/sample/admitted-group-post-6",school:"UCR (admitted, fall 2027)",moveIn:"2027-09-23",budget:"",housing:"dorm",location:"",sleep:"late",clean:"2",noise:"4",study:"outside",guests:"often",notes:"Said they'd rather not be contacted for now.",foundOn:"2026-11-09",status:"not-interested",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-7",handle:"u/night_owl_ucr_sample",source:"reddit",link:"https://example.com/sample/reddit-post-7",school:"UCR (admitted, fall 2027)",moveIn:"2027-09-24",budget:"",housing:"dorm",location:"",sleep:"late",clean:"3",noise:"3",study:"",guests:"sometimes",notes:"Gamer, stays up late, keeps headphones on.",foundOn:"2026-12-08",status:"not-contacted",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-8",handle:"Sofia R. (sample)",source:"facebook",link:"https://example.com/sample/facebook-post-8",school:"UCR",moveIn:"2027-08-15",budget:950,housing:"apartment",location:"Canyon Crest area",sleep:"standard",clean:"4",noise:"2",study:"room",guests:"rarely",notes:"Nursing major, wants a quiet apartment and shared cooking.",foundOn:"2026-11-27",status:"reached-out",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-9",handle:"Jordan_M_sample",source:"admitted-group",link:"https://example.com/sample/admitted-group-post-9",school:"UCR (admitted, fall 2027)",moveIn:"2027-09-23",budget:"",housing:"dorm",location:"",sleep:"standard",clean:"4",noise:"2",study:"room",guests:"",notes:"Said they already made a Roomiz profile.",foundOn:"2026-11-21",status:"responded",basis:"public",linkedUserId:null,linkedAt:null},
 {id:"out-sample-10",handle:"Ethan B. (sample)",source:"candidate-pool",link:"",school:"UCR",moveIn:"2027-09-01",budget:1500,housing:"apartment",location:"Downtown Riverside",sleep:"early",clean:"5",noise:"1",study:"outside",guests:"rarely",notes:"Works mornings at the gym, very tidy.",foundOn:"2026-10-30",status:"not-contacted",basis:"direct",linkedUserId:null,linkedAt:null}
];

// Fictional "I'm interested" clicks from other sample students, so the team view
// shows per-candidate counts and linking makes several matches at once.
window.ROOMIZ_OUTSIDE_INTEREST_SAMPLES = [
 {id:"int-sample-1",candidateId:"out-sample-1",studentId:"sample-stu-1",studentName:"Maya (sample student)",when:"12/2/2026, 4:10 PM",status:"waiting"},
 {id:"int-sample-2",candidateId:"out-sample-1",studentId:"sample-stu-2",studentName:"Theo (sample student)",when:"12/5/2026, 9:42 AM",status:"waiting"},
 {id:"int-sample-3",candidateId:"out-sample-2",studentId:"sample-stu-1",studentName:"Maya (sample student)",when:"12/3/2026, 11:05 AM",status:"waiting"},
 {id:"int-sample-4",candidateId:"out-sample-2",studentId:"sample-stu-3",studentName:"Aisha (sample student)",when:"12/6/2026, 7:30 PM",status:"waiting"},
 {id:"int-sample-5",candidateId:"out-sample-2",studentId:"sample-stu-4",studentName:"Ben (sample student)",when:"12/8/2026, 1:15 PM",status:"waiting"},
 {id:"int-sample-6",candidateId:"out-sample-9",studentId:"sample-stu-3",studentName:"Aisha (sample student)",when:"12/7/2026, 6:00 PM",status:"waiting"},
 {id:"int-sample-7",candidateId:"out-sample-8",studentId:"sample-stu-5",studentName:"Lucas (sample student)",when:"12/9/2026, 10:20 AM",status:"waiting"}
];
