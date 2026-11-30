export const GBM_PAGES = [
  { n: 1, title: "Step 1: Sketch your business idea", q: [["idea", "What is your initial business idea?"], ["offer", "What will you offer?"], ["customers", "Who are your customers?"], ["partners", "Who are your partners?"]] },
  { n: 2, title: "Step 1: Identify problems and needs", domains: [{ t: "Environmental challenges", q: [["env", "Which environmental challenges are tackled?"]] }, { t: "Social challenges", q: [["social", "Which social challenges are tackled?"]] }, { t: "Market needs", q: [["market", "What are the biggest customer needs?"]] }, { t: "Team motivations", q: [["team", "What motivates the team?"]] }] },
  { n: 3, title: "Step 1: Understand context (PESTEL)", domains: ["Political", "Economic", "Social", "Technological", "Environmental", "Legal"].map((x) => ({ t: x, q: [[`${x.toLowerCase()}_what`, `What ${x.toLowerCase()} aspects affect your business?`], [`${x.toLowerCase()}_how`, `How will they affect your project and how will you confront them?`]] })) },
  { n: 4, title: "Step 1: Set your goals", domains: [{ t: "Environmental challenges", q: [["env_problem", "Problems & needs"], ["env_obj", "Objectives"]] }, { t: "Social challenges", q: [["social_problem", "Problems & needs"], ["social_obj", "Objectives"]] }, { t: "Customer needs", q: [["cust_problem", "Problems & needs"], ["cust_obj", "Objectives"]] }, { t: "Team motivations", q: [["team_problem", "Problems & needs"], ["team_obj", "Objectives"]] }] },
  { n: 5, title: "Step 1: Synthesize mission & vision", plus: ["env_obj", "social_obj", "cust_obj", "team_obj"], q: [["mission", "Mission"], ["vision", "Vision"]] },
  { n: 6, title: "Step 1: Summary of context and objectives", star: [["Problems and needs (Environmental)", "env_problem"], ["Problems and needs (Social)", "social_problem"], ["Project objectives (Environmental)", "env_obj"], ["Project objectives (Social)", "social_obj"], ["Mission statement", "mission"], ["Vision statement", "vision"]], q: [["canvas_name", "Canvas name"], ["canvas_company", "Company"], ["canvas_value", "Value proposition"], ["canvas_cost", "Cost structure"], ["canvas_revenue", "Revenue streams"]] },
  { n: 7, title: "Step 2: 7a Identify and map stakeholders", plus: ["env_obj", "social_obj", "cust_obj", "team_obj"], q: [["stakeholders", "List stakeholders"], ["stakeholder_map", "How are they mapped?"], ["stakeholder_priority", "Which stakeholders are priority?"]] },
  { n: 8, title: "Step 2: 7b Stakeholder map", q: [] },
  { n: 9, title: "Step 2: 8 Customer segments", dynamic: "customerCards" },
  { n: 10, title: "Step 2: 9 Value proposition canvas", domains: [{ t: "Environmental value", q: [["vp_env", "Environmental value summary"]] }, { t: "Social value", q: [["vp_social", "Social value summary"]] }, { t: "Gain creators and pain relievers", q: [["vp_pain_rel", "Pain relievers"], ["vp_pains", "Pains"], ["vp_gain_create", "Gain creators"], ["vp_gains", "Gains"]] }, { t: "Products and services", q: [["vp_product_what", "What does the product/service do?"], ["vp_product_how", "How does it work?"], ["vp_functions", "Functions"]] }, { t: "Economic added value and feasibility", q: [["vp_economic", "Economic added value"]] }, { t: "Innovation value", q: [["vp_innovation", "Innovation value"]] }] },
  { n: 11, title: "Step 2: 10 Testing the value proposition", domains: [{ t: "Objectives", q: [["test_obj_h", "Hypothesis"], ["test_obj_q", "Questions"]] }, { t: "Customers", q: [["test_c_h", "Hypothesis"], ["test_c_q", "Questions"]] }, { t: "Stakeholders", q: [["test_s_h", "Hypothesis"], ["test_s_q", "Questions"]] }, { t: "Value proposition", q: [["test_v_h", "Hypothesis"], ["test_v_q", "Questions"]] }] },
  { n: 12, title: "Step 2: 10b Carrying out test and results", q: [["disc_participant", "Participants data"], ["disc_surprise", "What surprised you?"], ["disc_matter", "What mattered most?"], ["disc_learning", "Main themes/learned"], ["disc_future", "Future topics/questions"], ["disc_notes", "Notes"]] },
  { n: 13, title: "Step 2: 11 Pivoting value proposition", q: [["pivot_vp", "Reword value proposition"], ["pivot_stakeholders", "Stakeholders updates"], ["pivot_segment", "Customer segment updates"]] },
  { n: 14, title: "Step 2: 12a Customer channels and relationships", dynamic: "journeyStages" },
  { n: 15, title: "Step 2: 13 Key activities and resources", domains: [{ t: "Key activities", q: [["act_problem", "Problem solving"], ["act_production", "Production"], ["act_platform", "Platform/network/sales"], ["act_supply", "Supply chain management"]] }, { t: "Key resources", q: [["res_human", "Human capital"], ["res_physical", "Physical capital"], ["res_intel", "Intellectual and digital capital"], ["res_fin", "Financial capital"]] }] },
  {
    n: 16,
    title: "Step 2: 14a Ecodesign your business",
    display: "14a - Ecodesign your business",
    copy: [
      "After defining the key activities and resources, ecodesign the best solution to deliver your value. This exercise helps you rethink those activities and resources to assess and improve environmental performance.",
      "The ecodesign process is structured into three steps (ecodesign cards): evaluate and gather info, score, and improve.",
      "Before starting, select whether your business offers a product (and its related services) or a service only.",
      "To improve your score and further ecodesign your product/service, edit the lifecycle stages and save updates to refresh results."
    ],
    q: [["eco_type", "Business offers (Product/Service)"], ["eco_materials", "Materials & resources"], ["eco_production", "Production"], ["eco_packaging", "Packaging & distribution"], ["eco_use", "Use & maintenance"], ["eco_eol", "End of life management"], ["eco_service", "Service"], ["eco_sales", "Sales & communication"], ["eco_infra", "Infrastructure"], ["eco_result", "Ecodesign result"]]
  },
  {
    n: 17,
    title: "Step 2: 15 Summary of key activities/resources and customer relationships/channels",
    display: "15 - Summary of key activities and resources and customer relationships and channels",
    copy: [
      "Revise the content according to the results of the eco-design exercise.",
      "Key activities and resources are reported from Exercise 13. Update them based on the ecodesign results.",
      "Customer relationships and channels should reflect what you identified in the customer map."
    ],
    q: [
      ["s15_key_activities", "Key activities (summary)"],
      ["s15_key_resources", "Key resources (summary)"],
      ["s15_relationships", "Customer relationships"],
      ["s15_channels", "Customer channels"],
      ["s15_summary", "Overall summary of activities, resources, relationships, and channels"]
    ]
  },
  {
    n: 18,
    title: "Step 2: 16 Cost structure",
    display: "16 - Cost structure",
    copy: [
      "Brainstorm: go back to Exercise 13 to review activities and resources. List the investment costs to start the business and the most important costs inherent to your model (fixed and variable).",
      "Price: estimate costs for each item. Transform: reduce fixed costs as much as possible. Sum up the total fixed and variable costs. Recap anything that needs special attention."
    ],
    q: [
      ["s16_investment_costs", "Investment costs to start the business"],
      ["s16_investment_costs_estimate", "Estimated investment costs"],
      ["s16_fixed_costs", "Most important fixed costs"],
      ["s16_fixed_costs_estimate", "Estimated fixed costs"],
      ["s16_variable_costs", "Most important variable costs"],
      ["s16_variable_costs_estimate", "Estimated variable costs"],
      ["s16_fixed_costs_strategy", "Strategy to reduce fixed costs"],
      ["s16_total_costs", "Total fixed and variable costs (sum up)"],
      ["s16_recap", "Recap: special attention items"],
      ["s16_cost", "Cost structure summary"]
    ]
  },
  {
    n: 19,
    title: "Step 2: 17 Revenue streams",
    display: "17 - Revenue stream",
    copy: [
      "List the products and/or services you will deliver. Select a revenue model and assign a price for each stream.",
      "Describe the characteristics of each revenue stream, rank their importance, and link them to customer segments and channels."
    ],
    q: [
      ["s17_products_services", "Products and services you are offering"],
      ["s17_revenue_models", "Revenue model and pricing for each stream"],
      ["s17_revenue_characteristics", "Characteristics and ranking of revenue streams"],
      ["s17_additional_revenue", "Other ways to increase revenue"],
      ["s17_rev", "Revenue streams summary"]
    ]
  },
  {
    n: 20,
    title: "Step 2: 18 Summary of the cost structure and revenue streams",
    display: "18 - Summary of the cost structure and revenue streams",
    copy: [
      "Using the information gathered through Exercises 16 and 17, summarize your findings on the cost structure and revenue streams. Be clear and make sure you have the right numbers."
    ],
    plus: ["s16_cost", "s17_rev"],
    q: [["s18_summary_cost_revenue", "Summary of cost structure and revenue streams"]]
  },
  {
    n: 21,
    title: "Step 3: Test",
    display: "Step 3 - Test",
    copy: [
      "It is time for another test. You have a prototype, but you need to validate if it satisfies customer expectations, whether delivery works as planned, and if customers are willing to pay the price.",
      "Engage with customers and stakeholders to gather qualitative and quantitative feedback. The test is divided into the following exercises."
    ],
    q: []
  },
  {
    n: 22,
    title: "Design your test",
    display: "19 - Design your test!",
    copy: [
      "Identify the hypotheses that need validation (availability to pay, interest, delivery service, acceptance of products, etc.).",
      "Define the questions you need to raise and the ways you will validate them."
    ],
    q: [
      ["test_hypotheses", "Hypotheses to validate"],
      ["test_questions", "Questions to validate the hypotheses"],
      ["test_where", "Where are you going to test your prototype?"],
      ["test_early_adopters", "Who are your early adopters (name, number)?"],
      ["test_feedback_collection", "How will you collect their feedback?"]
    ]
  },
  {
    n: 23,
    title: "Design your test (plan)",
    display: "19a - Design your test!",
    q: [["test_plan", "How are you planning to get those hypotheses tested?"]]
  },
  {
    n: 24,
    title: "Carrying out the test and results",
    display: "19b - Carrying out the test and get results",
    copy: [
      "Go out to the streets, observe, and ask your first customers, stakeholders, and other people involved. Capture their satisfaction with price, quality, emotions, and encountered problems.",
      "Record findings using the discovery card and summarize your learnings."
    ],
    q: [
      ["test_participant_data", "Participant's data"],
      ["test_surprises", "What surprised you about participant responses?"],
      ["test_matters_most", "Which things matter most to the participant?"],
      ["test_main_themes", "Main themes or learnings"],
      ["test_new_topics", "New topics or questions to explore"],
      ["test_notes", "Notes"],
      ["test_learnings", "What did I learn about...?"],
      ["test_recap_problems", "Recap: problems and needs identified"],
      ["test_recap_objectives", "Set objectives based on findings"],
      ["test_recap_indicators", "Measure progress: indicators (optional)"]
    ]
  },
  {
    n: 25,
    title: "Customer satisfaction",
    display: "19c - Customer satisfaction",
    copy: [
      "Use the Satisfaction Card to collect specific information about customer satisfaction.",
      "Rate satisfaction from 1 (lowest) to 5 (highest) for the key aspects you choose, and record comments."
    ],
    q: [
      ["test_satisfaction_aspects", "Aspects you evaluated (price, quality, emotions, etc.)"],
      ["test_satisfaction_rating", "Satisfaction rating (1-5)"],
      ["test_satisfaction_comments", "Customer comments"]
    ]
  },
  {
    n: 26,
    title: "Step 4: Implement",
    display: "Step 4 - Implement",
    copy: [
      "After validating the model, carefully plan the development and management of your business and then proceed with operations.",
      "A multi-dimensional approach to planning touches every major area of the business and helps you manage day-to-day operations while pursuing long-term objectives."
    ],
    q: []
  },
  {
    n: 27,
    title: "Step 5: Measure and improve",
    display: "Step 5 - Measure and improve",
    copy: [
      "Green entrepreneurship tackles environmental and social challenges while providing fair value to partners.",
      "In the execution phase, regularly measure progress toward objectives and reinvent where necessary through impact measurement and continuous improvement."
    ],
    q: []
  },
  {
    n: 28,
    title: "Indicators",
    display: "20 - Indicators",
    copy: [
      "You are running your business, but do you know whether you are achieving your objectives? Measurement systems help you track progress and improve.",
      "Use your earlier project indicators, environmental performance indicators, and context analysis to set measurement parameters."
    ],
    q: [
      ["indicators_project", "Project indicators (overall)"],
      ["indicators_social", "Project indicators - social challenges"],
      ["indicators_customer", "Project indicators - customer needs"],
      ["indicators_team", "Project indicators - team motivators"],
      ["indicators_environmental", "Environmental performance indicators"]
    ]
  }
];

export const cardFields = [["segment", "Segment"], ["generic", "Generic description"], ["pains", "Pains"], ["gains", "Gains"], ["jobs", "Functions/jobs to cover"]];
export const stageFields = [["segment", "Customer segment"], ["order", "Order stage"], ["stage", "Stage"], ["emotion", "Emotions"], ["thoughts", "Needs & thoughts"], ["touch", "Touch points & channels"], ["ux", "Unique experience"], ["need", "What do we need to provide"]];
export const ecoCards = [
  ["eco_materials", "Materials & resources"],
  ["eco_production", "Production"],
  ["eco_packaging", "Packaging & distribution"],
  ["eco_use", "Use & maintenance"],
  ["eco_eol", "End of life management"],
  ["eco_service", "Service"],
  ["eco_sales", "Sales & communication"],
  ["eco_infra", "Infrastructure"]
];

export function buildQs(page, cards, stages, stakeholderRows, vpRows) {
  if (!page) return [];
  if (page.n === 8) {
    return Array.from({ length: stakeholderRows }).flatMap((_, i) => [
      { id: `stake_${i + 1}_name`, label: `Stakeholder ${i + 1} name` },
      { id: `stake_${i + 1}_business`, label: `Stakeholder ${i + 1} effect on business` },
      { id: `stake_${i + 1}_stakeholder`, label: `Business effect on stakeholder ${i + 1}` }
    ]);
  }
  if (page.n === 10) {
    const base = (page.domains || []).flatMap((d) => (d.q || []).map(([id, label]) => ({ id, label })));    
    const rows = Array.from({ length: vpRows }).flatMap((_, i) => [
      { id: `vp_row_${i + 1}_prop`, label: `Value proposition row ${i + 1}` },
      { id: `vp_row_${i + 1}_segment`, label: `Customer segment row ${i + 1}` }
    ]);
    return [...base, ...rows];
  }
  if (page.dynamic === "customerCards") return Array.from({ length: cards }).flatMap((_, i) => cardFields.map(([k, l]) => ({ id: `cust_${i + 1}_${k}`, label: `Customer card ${i + 1}: ${l}` })));
  if (page.dynamic === "journeyStages") return Array.from({ length: stages }).flatMap((_, i) => stageFields.map(([k, l]) => ({ id: `stage_${i + 1}_${k}`, label: `Stage ${i + 1}: ${l}` })));
  const a = (page.q || []).map(([id, label]) => ({ id, label }));
  const b = (page.domains || []).flatMap((d) => (d.q || []).map(([id, label]) => ({ id, label })));
  return [...a, ...b];
}

