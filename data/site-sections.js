// Approved section schemas and baseline copy. Template paths are server-owned.
const types = {
  "about-1": {
    "title": "Who we are",
    "partial": "cms/about-1",
    "fields": [
      ["copy1", "Heading: Who we are", 180],
      ["copy2", "Text: SR&C is a nonprofit organization based in Honiara, with", 3000],
      ["copy3", "Heading: Our mission", 180],
      ["copy4", "Heading: Who receives support?", 180],
      ["copy5", "Text: SR&C’s primary beneficiaries are members of The Church ", 3000]
    ],
    "defaults": {
      "copy1": "Who we are",
      "copy2": "SR&C is a nonprofit organization based in Honiara, with {{local-employees}} local employees. It works to support vulnerable families and communities through practical help and local service.",
      "copy3": "Our mission",
      "copy4": "Who receives support?",
      "copy5": "SR&C’s primary beneficiaries are members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands. SR&C also extends assistance to others in the wider community when directed by Church leadership."
    }
  },
  "about-2": {
    "title": "Our founders",
    "partial": "cms/about-2",
    "fields": [
      ["copy1", "Text: Our history", 3000],
      ["copy2", "Heading: Our founders", 180],
      ["copy3", "Text: SR&C was founded in 2025 by Corey and Janis Lindley, wi", 3000],
      ["biography", "Founders biography (one paragraph per line)", 7000],
      ["lead1", "Bold words to start paragraph 1", 80],
      ["lead2", "Bold words to start paragraph 2", 80],
      ["quote", "Big quote (shown after paragraph 1)", 400]
    ],
    "defaults": {
      "copy1": "Our history",
      "copy2": "Our founders",
      "copy3": "SR&C was founded in 2025 by Corey and Janis Lindley, with the support of local Solomon Islander citizens.",
      "biography": "Corey and Janis Lindley have spent decades helping families around the world build lives of dignity and self-reliance. Together, and with the support of local Solomon Islander citizens, they founded and continue to fund SR&C to solve the complex set of humanitarian issues they observed while living in the Solomon Islands on an 18-month mission for The Church of Jesus Christ of Latter-day Saints.\nCorey built his career scaling multiple billion-dollar businesses in the wellness industry, including Nu Skin Enterprises, where he was CFO, and doTERRA International, where he served as both CFO and CEO. Janis previously founded and supports several charities, including Bridle Up Hope Mapleton, an equine therapy non-profit that creates life-changing experiences for girls and women.",
      "lead1": "Why they started SR&C.",
      "lead2": "Their background.",
      "quote": "They love the people of the Solomon Islands and feel a deep sense of stewardship over the resources they have been blessed with."
    }
  },
  "about-3": {
    "title": "Our values",
    "partial": "cms/about-3",
    "fields": [
      ["copy1", "Text: What guides our work", 3000],
      ["copy2", "Heading: Our values", 180],
      ["copy3", "Heading: Faith in action", 180],
      ["copy4", "Text: We put our faith into service and care for others.", 3000],
      ["copy5", "Heading: Compassion", 180],
      ["copy6", "Text: We listen with empathy and treat people with respect.", 3000],
      ["copy7", "Heading: Integrity", 180],
      ["copy8", "Text: Honesty and accountability guide our decisions.", 3000],
      ["copy9", "Heading: Self-reliance", 180],
      ["copy10", "Text: We support families in building the ability to sustain ", 3000],
      ["copy11", "Heading: Family-centered support", 180],
      ["copy12", "Text: We believe strong families help build strong communitie", 3000]
    ],
    "defaults": {
      "copy1": "What guides our work",
      "copy2": "Our values",
      "copy3": "Faith in action",
      "copy4": "We put our faith into service and care for others.",
      "copy5": "Compassion",
      "copy6": "We listen with empathy and treat people with respect.",
      "copy7": "Integrity",
      "copy8": "Honesty and accountability guide our decisions.",
      "copy9": "Self-reliance",
      "copy10": "We support families in building the ability to sustain their progress.",
      "copy11": "Family-centered support",
      "copy12": "We believe strong families help build strong communities."
    }
  },
  "about-4": {
    "title": "Areas of support",
    "partial": "cms/about-4",
    "fields": [
      ["copy1", "Text: What we do", 3000],
      ["copy2", "Heading: Three pillars of support", 180],
      ["copy3", "Heading: Education", 180],
      ["copy4", "Text: Education", 3000],
      ["copy5", "Heading: Basic human needs", 180],
      ["copy6", "Text: Basic human needs", 3000],
      ["copy7", "Heading: Job creation", 180],
      ["copy8", "Text: Job creation", 3000]
    ],
    "defaults": {
      "copy1": "What we do",
      "copy2": "Three pillars of support",
      "copy3": "Education",
      "copy4": "Tuition support for children and youth from nursery through Form 7, with school essentials for families in genuine need. SR&C also supports mentoring and, where possible, further education and vocational training.",
      "copy5": "Basic human needs",
      "copy6": "Safer homes, clean water and emergency help. SR&C repairs and strengthens homes against natural disasters, provides water tanks, sinks and sanitation, and extends humanitarian aid to widows, older adults and families with disabilities.",
      "copy7": "Job creation",
      "copy8": "Local jobs that build self-reliance. SR&C employs {{local-employees}} local people on its crews and projects, and is starting businesses of its own, so people can hold a job first and build toward a business."
    }
  },
  // "About the Solomon Islands" (added 2026-12-03): wantok, the flag photo,
  // four short boxes and a closing line. Every piece is edited in the Website
  // editor; keep each one short and light.
  "about-islands": {
    "title": "About the Solomon Islands",
    "partial": "cms/about-islands",
    "fields": [
      ["copy1", "Small line above the heading", 180],
      ["copy2", "Words before the big name", 180],
      ["copy4", "Text under the big name", 600],
      ["wantokWord", "Wantok box: the word", 60],
      ["wantokSay", "Wantok box: how to say it", 180],
      ["wantokText", "Wantok box: what it means", 800],
      ["flagHeading", "Photo: heading", 180],
      ["flagText", "Photo: text", 800],
      ["box1Heading", "Box 1: heading", 80],
      ["box1Text", "Box 1: text", 400],
      ["box2Heading", "Box 2: heading", 80],
      ["box2Text", "Box 2: text", 400],
      ["box3Heading", "Box 3: heading", 80],
      ["box3Text", "Box 3: text", 400],
      ["box4Heading", "Box 4: heading", 80],
      ["box4Text", "Box 4: text", 400],
      ["closingBold", "Closing line: the big words", 180],
      ["closingText", "Closing line: the rest", 400]
    ],
    "photoFields": [
      ["photo", "Photo"]
    ],
    "defaults": {
      "copy1": "Where we work",
      "copy2": "Welcome to the",
      "copy4": "Nearly 1,000 islands. Around 70 languages. One big, happy family.",
      "wantokWord": "Wantok",
      "wantokSay": "Say it “WAN-tok”. It comes from “one talk”.",
      "wantokText": "Your wantoks are the people who share your language: your family, your neighbours, your whole village. Wantoks look after each other, share what they have, and always make room at the table.",
      "flagHeading": "Proud of the flag",
      "flagText": "Blue for the sea, green for the land, a stripe of yellow sunshine and five white stars. On Independence Day, 7 July, the whole country dresses up in it.",
      "photo": "flag-day-women",
      "box1Heading": "Joy",
      "box1Text": "Quick to smile, laugh and sing. There’s a reason they’re called the Happy Isles.",
      "box2Heading": "Traditions",
      "box2Text": "Panpipe bands, custom dances, hand-carved canoes, and shell money still made by hand.",
      "box3Heading": "Values",
      "box3Text": "Family first, faith in God, respect for elders, and sharing with your wantoks.",
      "box4Heading": "For fun",
      "box4Text": "Football and futsal, fishing, swimming, string bands and church choirs that raise the roof.",
      "closingBold": "The Solomon Islands matter.",
      "closingText": "Every family, every village, every wantok. That’s why we’re here."
    }
  },
  "about-5": {
    "title": "Stewardship",
    "partial": "cms/about-5",
    "fields": [
      ["copy1", "Text: How the work is guided", 3000],
      ["copy2", "Heading: Local needs and careful stewardship.", 180],
      ["copy3", "Heading: Community-based decisions", 180],
      ["copy4", "Text: Local Church leaders, Relief Society sisters, and minis", 3000],
      ["copy5", "Heading: Financial accountability", 180],
      ["accountabilityText", "Financial accountability", 3000]
    ],
    "defaults": {
      "copy1": "How the work is guided",
      "copy2": "Local needs and careful stewardship.",
      "copy3": "Community-based decisions",
      "copy4": "Local Church leaders, Relief Society sisters, and ministering assignments help identify needs. A committee guides decisions in consultation with donors and partners.",
      "copy5": "Financial accountability",
      "accountabilityText": "SR&C uses cash-based accounting, submits monthly reports to donors and authorities, and reviews and approves every expenditure."
    }
  },
  "about-6": {
    "title": "Our organization",
    "partial": "cms/about-6",
    "fields": [
      ["copy1", "Text: Our organization", 3000],
      ["copy2", "Heading: More about SR&C", 180],
      ["copy3", "Heading: History", 180],
      ["copy4", "Text: Founded in 2025 by Corey and Janis Lindley, with the su", 3000],
      ["copy5", "Heading: Board and leadership", 180],
      ["copy6", "Text: Founded and led by Corey and Janis Lindley. A committee", 3000],
      ["copy7", "Heading: Legal status", 180],
      ["copy8", "Heading: Acknowledged supporters", 180],
      ["copy9", "Text: SR&C is grateful for the Lindley Family, The Church of ", 3000],
      ["legalText", "Legal status", 3000]
    ],
    "defaults": {
      "copy1": "Our organization",
      "copy2": "More about SR&C",
      "copy3": "History",
      "copy4": "Founded in 2025 by Corey and Janis Lindley, with the support of local Solomon Islander citizens.",
      "copy5": "Board and leadership",
      "copy6": "Founded and led by Corey and Janis Lindley. A committee guides decisions in consultation with donors and partners.",
      "copy7": "Legal status",
      "copy8": "Acknowledged supporters",
      "copy9": "SR&C is grateful for Orchard Charities, its main funder to date; the Lindley Family; The Church of Jesus Christ of Latter-day Saints; and the local Church leaders, Relief Society sisters, volunteers, and community members who make its work possible.",
      "legalText": "A nonprofit registered under the Charitable Trust Act of the Solomon Islands, CT 134 of 2026."
    }
  },
  "accountability-1": {
    "title": "Financial oversight",
    "partial": "cms/accountability-1",
    "fields": [
      ["copy1", "Text: Financial oversight", 3000],
      ["copy2", "Heading: How SR&C manages its funds", 180],
      ["item0title", "Funding sources: heading", 180],
      ["item0text", "Funding sources: text", 3000],
      ["item1title", "Transparent reporting: heading", 180],
      ["item1text", "Transparent reporting: text", 3000],
      ["item2title", "Accountability: heading", 180],
      ["item2text", "Accountability: text", 3000],
      ["item3title", "Who is paid: heading", 180],
      ["item3text", "Who is paid: text", 3000]
    ],
    "defaults": {
      "copy1": "Financial oversight",
      "copy2": "How SR&C manages its funds",
      "item0title": "Funding sources",
      "item0text": "Funded mainly by Orchard Charities to date, supplemented by other donors and potential Church grants. SR&C plans to expand its donor base over time and to generate revenue of its own.",
      "item1title": "Transparent reporting",
      "item1text": "Cash-based accounting, with monthly reports submitted to donors and authorities.",
      "item2title": "Accountability",
      "item2text": "All expenditures are reviewed and approved to ensure responsible stewardship.",
      "item3title": "Who is paid",
      "item3text": "SR&C’s founders and its supporters in the United States volunteer their time and are not paid. SR&C’s paid staff are its {{local-employees}} local employees in the Solomon Islands, because creating local jobs is part of SR&C’s mission."
    }
  },
  "accountability-2": {
    "title": "Where support goes",
    "partial": "cms/accountability-2",
    "fields": [
      ["copy1", "Text: Where support goes", 3000],
      ["copy2", "Heading: All resources go to humanitarian and educational support.", 180]
    ],
    "defaults": {
      "copy1": "Where support goes",
      "copy2": "All resources go to humanitarian and educational support."
    }
  },
  "accountability-3": {
    "title": "Governance",
    "partial": "cms/accountability-3",
    "fields": [
      ["copy1", "Text: Governance", 3000],
      ["copy2", "Heading: How SR&C is run", 180],
      ["copy3", "Heading: Legal status", 180],
      ["copy4", "Text: Registered under the Charitable Trust Act of the Solomo", 3000],
      ["item0title", "Who we serve: heading", 180],
      ["item0text", "Who we serve: text", 3000],
      ["item1title", "How needs are found: heading", 180],
      ["item1text", "How needs are found: text", 3000],
      ["item2title", "How decisions are made: heading", 180],
      ["item2text", "How decisions are made: text", 3000],
      ["item3title", "Who does the work: heading", 180],
      ["item3text", "Who does the work: text", 3000]
    ],
    "defaults": {
      "copy1": "Governance",
      "copy2": "How SR&C is run",
      "copy3": "Legal status",
      "copy4": "Registered under the Charitable Trust Act of the Solomon Islands, CT 134 of 2026.",
      "item0title": "Who we serve",
      "item0text": "Members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands, and others in the wider community when Church leaders direct.",
      "item1title": "How needs are found",
      "item1text": "Local Church leaders, Relief Society sisters and ministering visits identify the families most in need.",
      "item2title": "How decisions are made",
      "item2text": "A committee guides decisions in consultation with donors and partners.",
      "item3title": "Who does the work",
      "item3text": "A local team based in Honiara, with {{local-employees}} local employees, all members of the Church, including many local priesthood leaders."
    }
  },
  "accountability-4": {
    "title": "Looking ahead",
    "partial": "cms/accountability-4",
    "fields": [
      ["copy1", "Text: Looking ahead", 3000],
      ["copy2", "Heading: What comes next", 180],
      ["copy3", "Text: SR&C will continue to operate as a nonprofit.", 3000],
      ["plans", "Future plans (one per line)", 7000]
    ],
    "defaults": {
      "copy1": "Looking ahead",
      "copy2": "What comes next",
      "copy3": "SR&C will continue to operate as a nonprofit.",
      "plans": "Expanding educational sponsorships to more families.\nIncreasing water and sanitation projects in rural areas.\nTwo 6-month pilots for businesses SR&C will own: a café and shave ice shop, and a farming and gardens business.\nEstablishing sustainable funding mechanisms for long-term impact, so all resources stay directed toward humanitarian and educational support."
    }
  },
  "pillar-3": {
    "title": "Results",
    "partial": "cms/pillar-3",
    "fields": [
      ["copy1", "Text: Progress so far", 3000],
      ["copy2", "Heading: Results", 180]
    ],
    "defaults": {
      "copy1": "Progress so far",
      "copy2": "Results"
    }
  },
  "pillar-4": {
    "title": "Photos",
    "partial": "cms/pillar-4",
    "fields": [
      ["copy1", "Text: From the field", 3000],
      ["copy2", "Heading: Photos", 180]
    ],
    "defaults": {
      "copy1": "From the field",
      "copy2": "Photos"
    }
  },
  "pillar-5": {
    "title": "Success stories",
    "partial": "cms/pillar-5",
    "fields": [
      ["copy1", "Text: Everyday progress, told with care", 3000],
      ["copy2", "Heading: Success stories", 180],
      ["copy3", "Text: Real stories are anonymous or shared with recorded cons", 3000]
    ],
    "defaults": {
      "copy1": "Everyday progress, told with care",
      "copy2": "Success stories",
      "copy3": "Real stories are anonymous or shared with recorded consent. Photos of children appear only with a parent or guardian’s consent, and we never publish children’s names or home locations."
    }
  },
  "pillar-6": {
    "title": "More of our work",
    "partial": "cms/pillar-6",
    "fields": [
      ["copy1", "Heading: More of our work", 180]
    ],
    "defaults": {
      "copy1": "More of our work"
    }
  },
  "education-goals": {
    "title": "Goals",
    "partial": "cms/pillar-1",
    "fields": [
      ["copy1", "Text: What we’re working toward", 3000],
      ["copy2", "Heading: Goals", 180],
      ["goals", "Goals (one per line)", 7000],
      ["howSupportHelps", "How support helps", 3000]
    ],
    "defaults": {
      "copy1": "What we’re working toward",
      "copy2": "Goals",
      "goals": "Give every child the chance to learn and grow, with educational support from nursery to Form 7.\nSupport access to higher education and vocational training where possible.\nExpand educational sponsorships to more families.",
      "howSupportHelps": "Support pays tuition and school essentials for families in genuine need. Field officers record each payment with its receipt, and staff review it before it counts in our results."
    }
  },
  "education-programs": {
    "title": "Projects",
    "partial": "cms/pillar-2",
    "fields": [
      ["copy1", "Text: What SR&C does", 3000],
      ["copy2", "Heading: Projects", 180],
      ["program0name", "Program 1: name", 180],
      ["program0summary", "Program 1: summary", 3000],
      ["program1name", "Program 2: name", 180],
      ["program1summary", "Program 2: summary", 3000],
      ["program2name", "Program 3: name", 180],
      ["program2summary", "Program 3: summary", 3000]
    ],
    "defaults": {
      "copy1": "What SR&C does",
      "copy2": "Projects",
      "program0name": "Tuition assistance",
      "program0summary": "Tuition fees for children and youth from nursery to Form 7, provided in part through SR&C’s role as an authorized provider of Church P-13 funds, so support is channelled responsibly and equitably.",
      "program1name": "School essentials",
      "program1summary": "Uniforms, books and other school essentials, only for families in genuine need, particularly those without any source of income.",
      "program2name": "Student mentoring",
      "program2summary": "Mentoring students to encourage both academic success and spiritual growth."
    }
  },
  "basic-needs-goals": {
    "title": "Goals",
    "partial": "cms/pillar-1",
    "fields": [
      ["copy1", "Text: What we’re working toward", 3000],
      ["copy2", "Heading: Goals", 180],
      ["goals", "Goals (one per line)", 7000],
      ["howSupportHelps", "How support helps", 3000]
    ],
    "defaults": {
      "copy1": "What we’re working toward",
      "copy2": "Goals",
      "goals": "Transform shelters into safe and dignified homes.\nEnsure every family has access to safe drinking water.\nIncrease water and sanitation projects in rural areas.\nExtend humanitarian aid in partnership with The Church of Jesus Christ of Latter-day Saints and charitable donors.",
      "howSupportHelps": "Support pays for home repairs, water tanks, sanitation facilities and relief during emergencies. Each project is documented on site and checked by staff before it is published."
    }
  },
  "basic-needs-programs": {
    "title": "Projects",
    "partial": "cms/pillar-2",
    "fields": [
      ["copy1", "Text: What SR&C does", 3000],
      ["copy2", "Heading: Projects", 180],
      ["program0name", "Program 1: name", 180],
      ["program0summary", "Program 1: summary", 3000],
      ["program1name", "Program 2: name", 180],
      ["program1summary", "Program 2: summary", 3000],
      ["program2name", "Program 3: name", 180],
      ["program2summary", "Program 3: summary", 3000],
      ["program3name", "Program 4: name", 180],
      ["program3summary", "Program 4: summary", 3000],
      ["program4name", "Program 5: name", 180],
      ["program4summary", "Program 5: summary", 3000],
      ["program5name", "Program 6: name", 180],
      ["program5summary", "Program 6: summary", 3000],
      ["program6name", "Program 7: name", 180],
      ["program6summary", "Program 7: summary", 3000]
    ],
    "defaults": {
      "copy1": "What SR&C does",
      "copy2": "Projects",
      "program0name": "Housing repair and home improvement",
      "program0summary": "Structural repairs for vulnerable families, including widows, the elderly and single parents.",
      "program1name": "Disaster-resistant homes",
      "program1summary": "Reinforcing homes against natural disasters.",
      "program2name": "Clean water (WASH stations)",
      "program2summary": "Building WASH stations at members’ homes: a water tank, toilet, shower and sink for each family.",
      "program3name": "Hygiene and sanitation",
      "program3summary": "Providing sanitation facilities and promoting hygiene to prevent disease.",
      "program4name": "Emergency and disaster relief",
      "program4summary": "Extending aid during emergencies and natural disasters, working with local Church leaders to identify urgent needs.",
      "program5name": "Support for vulnerable families",
      "program5summary": "Humanitarian assistance for widows, the elderly and families with disabilities.",
      "program6name": "Food support",
      "program6summary": "Food for widows and single mothers who have no way to earn a living and no family to help."
    }
  },
  "job-creation-goals": {
    "title": "Goals",
    "partial": "cms/pillar-1",
    "fields": [
      ["copy1", "Text: What we’re working toward", 3000],
      ["copy2", "Heading: Goals", 180],
      ["goals", "Goals (one per line)", 7000],
      ["howSupportHelps", "How support helps", 3000]
    ],
    "defaults": {
      "copy1": "What we’re working toward",
      "copy2": "Goals",
      "goals": "Build capacity for families to sustain their own progress.\nStart small businesses that hire community members.\nPrepare employees to run businesses of their own.",
      "howSupportHelps": "Support helps SR&C start small businesses that hire community members. Each business reports how many people it employs and how much of its own costs it covers, so we can see progress toward standing on its own."
    }
  },
  "job-creation-programs": {
    "title": "Projects",
    "partial": "cms/pillar-2",
    "fields": [
      ["copy1", "Text: What SR&C does", 3000],
      ["copy2", "Heading: Projects", 180],
      ["program0name", "Program 1: name", 180],
      ["program0summary", "Program 1: summary", 3000],
      ["program1name", "Program 2: name", 180],
      ["program1summary", "Program 2: summary", 3000],
      ["program2name", "Program 3: name", 180],
      ["program2summary", "Program 3: summary", 3000],
      ["program3name", "Program 4: name", 180],
      ["program3summary", "Program 4: summary", 3000]
    ],
    "defaults": {
      "copy1": "What SR&C does",
      "copy2": "Projects",
      "program0name": "Employment on SR&C projects",
      "program0summary": "Active members of the Church, including many local priesthood leaders, are employed on SR&C projects, providing both livelihood and service.",
      "program1name": "Local building crews",
      "program1summary": "Local SR&C crews build the WASH stations and repair homes, so that work also creates jobs.",
      "program2name": "SR&C small businesses",
      "program2summary": "Businesses SR&C starts so community members can learn to hold a job before running a business of their own.",
      "program3name": "Microloans",
      "program3summary": "More than 600 microloans went to members who had taken the Church’s Starting and Growing a Business class. Most of those businesses didn’t succeed: most borrowers had never held a job, and business money often went to family needs. That lesson led to the new model: a job first, then a business."
    }
  },
  "text-photo": {
    "title": "Text and photo",
    "partial": "cms/text-photo",
    "fields": [
      ["heading", "Heading", 180],
      ["body", "Text (one paragraph per line)", 7000]
    ],
    "photoFields": [
      ["photo", "Photo"]
    ],
    "defaults": {
      "heading": "New section",
      "body": "Add your text here.",
      "photo": ""
    }
  }
};
const groups = {
  "about": ["about-1", "about-2", "about-3", "about-4", "about-5", "about-6"],
  "solomon-islands": ["about-islands"],
  "accountability": ["accountability-1", "accountability-2", "accountability-3", "accountability-4"],
  "education": ["education-goals", "education-programs", "pillar-3", "pillar-4", "pillar-5", "pillar-6"],
  "basic-needs": ["basic-needs-goals", "basic-needs-programs", "pillar-3", "pillar-4", "pillar-5", "pillar-6"],
  "job-creation": ["job-creation-goals", "job-creation-programs", "pillar-3", "pillar-4", "pillar-5", "pillar-6"]
};
// The sections a page starts with, when different from the full list above.
// About starts with: who we are, founders, the three pillars, our values and
// more about SR&C (legal status, supporters). Stewardship can still be added
// back in the Website editor.
const startingSections = {
  "about": ["about-1", "about-2", "about-4", "about-3", "about-6"]
};
module.exports = { types, groups, startingSections };
