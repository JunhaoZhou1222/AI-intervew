(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticeEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const roles = [
    { id: 'software', name: 'Graduate Software Engineer', label: 'Software engineering', description: 'Describe a project where you worked with others, fixed a problem, or made a contribution.' },
    { id: 'data', name: 'Graduate Data Analyst', label: 'Data analysis', description: 'Use a data project to explain your decisions, how you shared your findings, and what happened next.' },
    { id: 'product', name: 'Product Intern', label: 'Product internship', description: 'Explain how your team chose which user needs to address and what you did next.' },
    { id: 'general', name: 'Graduate / Internship Role', label: 'Graduate jobs and internships', description: 'Choose a specific example from a class, a club, or a part-time job.' }
  ];
  const focuses = [
    { id: 'teamwork', label: 'Teamwork', description: 'Explain what the team achieved and what you contributed.' },
    { id: 'problem', label: 'Problem solving', description: 'Describe how you spotted a problem, compared options, and took action.' },
    { id: 'leadership', label: 'Taking initiative', description: 'Give an example of something you did to move a project forward.' },
    { id: 'learning', label: 'Learning from experience', description: 'Explain how you used feedback to change what you did.' }
  ];

  const contexts = {
    software: ['a software project', 'a technical problem in a project', 'your project team', 'a new development tool or technique'],
    data: ['a data analysis project', 'a problem with data quality or analysis', 'people working on an analysis', 'a new analysis tool or method'],
    product: ['a product or user research project', 'an unclear user need or product requirement', 'a project involving different stakeholders', 'a new research or product planning method'],
    general: ['a university, society or work project', 'a difficult problem at university or work', 'a group at university or work', 'a new skill for a project or responsibility']
  };

  const hints = {
    teamwork: ['Start with the team goal, then focus on what you did.', 'Describe the disagreement. How did you listen to each person and help the group decide?', 'Choose a time when you had to share tasks or keep others up to date.'],
    problem: ['Explain why the problem mattered, what you decided, and what you did.', 'Which options did you consider? Explain why you chose one.', 'You can use an example where things went wrong. Explain what you learned.'],
    leadership: ['Choose a time you stepped up. You can use an example where someone else was in charge.', 'Explain how you got others involved and earned their support.', 'What did you take responsibility for? How did you track progress?'],
    learning: ['What did you need to learn? Describe how you learned it and put it into practice.', 'Choose one piece of feedback and explain what you changed.', 'Describe how you would use what you learned next time.']
  };

  function getQuestions(roleId, focusId, count) {
    const role = Object.prototype.hasOwnProperty.call(contexts, roleId) ? roleId : 'general';
    const focus = Object.prototype.hasOwnProperty.call(hints, focusId) ? focusId : 'teamwork';
    const c = contexts[role];
    const sets = {
      teamwork: [
        `Tell me about a time you worked with others on ${c[0]}. What was your own contribution?`,
        `Describe a disagreement within ${c[2]}. How did you help the group move forward?`,
        `Tell me about a time communication became difficult during ${c[0]}. What did you do?`
      ],
      problem: [
        `Tell me about a time you dealt with ${c[1]}. How did you approach it?`,
        `Describe a difficult decision you made during ${c[0]}. How did you compare the options?`,
        `Tell me about an approach that did not work as planned during ${c[0]}. What did you change?`
      ],
      leadership: [
        `Tell me about a time you took the initiative in ${c[0]}. What prompted you to act?`,
        `Describe a time you helped ${c[2]} make progress without having formal authority.`,
        `Tell me about a time you took responsibility when ${c[0]} was falling behind.`
      ],
      learning: [
        `Tell me about a time you had to learn ${c[3]} quickly. How did you use what you learned?`,
        `Describe feedback you received during ${c[0]}. How did you respond to it?`,
        `Tell me about a mistake you made during ${c[0]}. What would you do differently now?`
      ]
    };
    const n = Number.isFinite(Number(count)) ? Math.max(1, Math.min(3, Math.floor(Number(count)))) : 3;
    return sets[focus].slice(0, n).map((text, i) => ({ id: `${role}-${focus}-${i + 1}`, text, hint: hints[focus][i] }));
  }

  const criteria = [
    {
      key: 'S', label: 'Situation', title: 'Situation',
      pattern: /\b(?:during|when|at university|in (?:my|our|a|the) (?:final|second|first|course|university|group|team|project|internship|society|part[- ]time))\b/i,
      suggestion: 'Set the scene. What were you working on, what was difficult, and why did it matter?'
    },
    {
      key: 'T', label: 'Task', title: 'Task',
      pattern: /\b(?:my (?:task|role|goal|responsibility)|our (?:task|goal|aim)|i was (?:responsible|asked|assigned)|we (?:needed|had) to|i (?:needed|had) to|the (?:goal|objective|task) was)\b/i,
      suggestion: 'Explain the goal and what you were responsible for.'
    },
    {
      key: 'A', label: 'Action', title: 'Action',
      pattern: /\bi (?:personally |then |first |also |subsequently )?(?:built|created|developed|designed|implemented|tested|debugged|analysed|analyzed|checked|reviewed|compared|interviewed|organised|organized|scheduled|proposed|documented|wrote|introduced|spoke|asked|listened|explained|prioritised|prioritized|coordinated|contacted|investigated|revised|read|practised|practiced|learned|learnt|used|met|collected|split|mapped|changed|identified|researched|validated|presented)\b/i,
      suggestion: 'Use “I” to describe two or three steps you took. Explain why you chose them.'
    },
    {
      key: 'R', label: 'Result', title: 'Result',
      pattern: /\b(?:as a result|the result was|this (?:led to|resulted in|helped|reduced|improved|enabled)|we (?:delivered|completed|finished|achieved)|our (?:team|project) (?:delivered|completed|achieved)|(?:reduced|increased|improved) .{0,55} by \d|i (?:learned|learnt) that)\b/i,
      suggestion: 'Describe what changed or what you learned. Only use numbers you can back up.'
    }
  ];

  function sentences(text) {
    // Keep each match verbatim: every quoted piece must exist in the submitted answer.
    return text.match(/[^.!?\n]+(?:[.!?]+|$)/g) || [text];
  }

  function evidenceFor(text, pattern) {
    const sentence = sentences(text).find(item => pattern.test(item));
    if (!sentence) return '';
    const trimmed = sentence.trim();
    // Return a literal excerpt even when long; no invented ellipsis inside the quote.
    if (trimmed.length <= 220) return trimmed;
    const match = pattern.exec(trimmed);
    const start = Math.max(0, match.index - 45);
    return trimmed.slice(start, start + 220).trim();
  }

  function analyzeAnswer(answer) {
    const text = typeof answer === 'string' ? answer.trim() : '';
    const words = text.match(/[A-Za-z]+(?:['’\-][A-Za-z]+)*/g) || [];
    const wordCount = words.length;
    const letterCount = (text.match(/[A-Za-z]/g) || []).length;
    const nonLatinCount = (text.match(/[\u3400-\u9FFF]/g) || []).length;
    const englishEnough = letterCount >= 15 && letterCount > nonLatinCount;
    const signals = criteria.map(c => {
      const evidence = englishEnough ? evidenceFor(text, c.pattern) : '';
      return { key: c.key, label: c.label, title: c.title, found: !!evidence, evidence, suggestion: c.suggestion };
    });
    const matched = signals.filter(s => s.found);
    const missing = signals.filter(s => !s.found);
    const strengths = matched.slice(0, 3).map(s => ({
      title: `Wording linked to the ${s.label.toLowerCase()}`,
      detail: `This excerpt includes words linked to the ${s.label.toLowerCase()}. Check whether it gives a clear, specific answer to the question.`,
      evidence: s.evidence
    }));
    const improvements = missing.map(s => ({ title: `Clarify the ${s.label.toLowerCase()}`, detail: s.suggestion }));
    if (!text) {
      improvements.unshift({ title: 'Start with one example', detail: 'Your answer is empty. Think of a recent class project, club activity, or part-time job.' });
    } else if (!englishEnough) {
      improvements.unshift({ title: 'Try answering in English', detail: 'The demo needs more English text to check the structure of your answer.' });
    } else if (wordCount < 35) {
      improvements.unshift({ title: 'Develop one example', detail: 'Your answer is brief. Add your goal, the steps you took, and what happened next. The detail matters more than the length.' });
    }
    if (missing.length === 0) {
      improvements.push({ title: 'Check the details', detail: 'The demo found wording for all four STAR steps. Check that your example answers the question, the actions are yours, and the facts support the result.' });
    }
    let followUp;
    if (!text || !englishEnough || wordCount < 12) {
      followUp = 'Could you share one specific example in English, including what happened and what you personally did?';
    } else if (!signals[2].found) {
      followUp = 'What did you personally do in this situation, and why did you choose those steps?';
    } else if (!signals[3].found) {
      followUp = 'What happened after you took those steps? What evidence or feedback helped you judge the outcome?';
    } else if (!signals[1].found) {
      followUp = 'What exactly were you responsible for, and what did you need to achieve?';
    } else if (!signals[0].found) {
      followUp = 'Could you explain the context and why this situation mattered to the people involved?';
    } else {
      followUp = 'Looking back, what would you do differently next time, and how would you apply that lesson in this role?';
    }
    let note = 'The demo looks for a few common English phrases and can miss details or match them by mistake. It cannot judge accuracy, relevance, or fit for a role.';
    if (!englishEnough && text) note = 'There is too little English text to check. ' + note;
    return { wordCount, signals, strengths, improvements, followUp, note };
  }

  function getCoachReply(kind, answer, questionText) {
    const result = analyzeAnswer(answer);
    const lead = 'Rule-based tip. ';
    if (kind === 'evidence') {
      const action = result.signals.find(s => s.key === 'A');
      if (action.found) return `${lead}You wrote, “${action.evidence}” Why did you choose that approach? What did you see or hear that told you it worked? Use facts you know.`;
      return `${lead}Pick a general statement such as “We worked well together.” Add what you personally did and what happened next. If you have no numbers, mention a deadline you met, feedback you received, or a problem you found.`;
    }
    if (kind === 'next') {
      const target = result.signals.find(s => !s.found);
      return `${lead}${target ? target.suggestion : 'Keep the facts, cut repetition, and explain why you took each step.'} Choose one change you want to make and try it in your revised answer.`;
    }
    const missing = result.signals.filter(s => !s.found).map(s => s.label.toLowerCase()).join(', ');
    return `${lead}Tell one true story using the four STAR steps (situation, task, action, and result). ${missing ? `Check these steps first (${missing}). The demo could not find clear wording for them.` : 'The demo found wording for all four steps. Check that each one is specific and relevant.'}${questionText ? ` The interviewer asked, “${String(questionText).slice(0, 260)}” Check that your example answers that question.` : ''}`;
  }

  function getDemoAnswer(question) {
    const id = typeof question === 'string' ? question : question && question.id || 'software-teamwork-1';
    const role = id.split('-')[0];
    const focus = id.split('-')[1];
    const number = Number(id.split('-')[2]) || 1;
    const project = {
      software: 'a university software project to build a student events website',
      data: 'a university data project to explore travel survey results',
      product: 'a university product project to improve a student booking service',
      general: 'a university society project to organise a welcome event'
    }[role] || 'a university group project';
    const narratives = {
      teamwork: `During ${project}, our team was behind schedule because we had different expectations about the final work. My task was to coordinate the next stage. I organised a short meeting and asked each person to explain their priorities. I documented the agreed tasks and checked progress with the team twice that week. We completed the agreed work before the presentation. I learned that making responsibilities explicit helped us avoid repeating the same discussion.`,
      problem: `During ${project}, we found that part of our original plan would not work before the deadline. My task was to investigate the issue and suggest a realistic alternative. I compared two possible approaches and tested the smaller one first. I documented the limitations so the team could decide what to include. As a result, we delivered a smaller version that met the main project requirement. I learned that testing assumptions early would have saved us time.`,
      leadership: `During ${project}, our team had not agreed who would coordinate the remaining work. We needed to prepare for a presentation the following week. I proposed a short planning meeting and asked each person what they could finish. I created a shared task list and reviewed progress with the group. We completed the presentation together. I learned that taking initiative works better when people help shape the plan.`,
      learning: `During ${project}, I needed to learn a method I had not used before. My task was to apply it to one part of the project and explain it to the team. I read the introductory guide and practised with a small example. I asked a teammate to review my first attempt and revised it after their feedback. As a result, I completed my assigned part and could explain the main limitations. I learned that combining practice with early feedback helped me identify mistakes.`
    };
    const laterNarratives = {
      teamwork: [
        `During ${project}, two teammates disagreed about whether to add more features or finish the existing work. My task was to help the group agree on the next step. I asked each person to explain their concern, then compared both options against our deadline. I documented an agreement to finish the essential work first. As a result, we completed the main requirements and kept the extra ideas for a later version. I learned that agreeing on a shared criterion made the disagreement easier to resolve.`,
        `During ${project}, important updates were spread across several messages and one teammate missed a change. My task was to clarify the current plan. I created a single shared task list and asked everyone to confirm their responsibilities. I summarised changes after each meeting. As a result, the team could find the latest decisions in one place and we completed the next milestone together. I learned that clear communication requires checking understanding, not just sending information.`
      ],
      problem: [
        `During ${project}, we had to decide whether to expand the scope or protect time for testing. My task was to recommend a workable plan. I compared the expected value, effort and risks of both options. I proposed keeping the essential requirements and using the remaining time to check the work. As a result, we delivered the main outcome with a clear explanation of its limitations. I learned that a smaller, well-checked result can be more useful than unfinished extras.`,
        `During ${project}, our first approach produced a result that did not meet the assignment requirements. My task was to find out why and help revise it. I reviewed the requirements, compared them with our work and identified an assumption we had not checked. I tested a smaller revised approach before the team continued. As a result, we completed a version that addressed the main requirement. I learned that I should test the most uncertain assumption earlier.`
      ],
      leadership: [
        `During ${project}, progress slowed because the team had no shared plan and I was not the formal leader. We needed to agree what to finish first. I proposed a short meeting and asked teammates what support they needed. I created a draft plan based on their suggestions and invited changes instead of assigning tasks unilaterally. As a result, we completed the next stage with responsibilities everyone had agreed to. I learned that influence can come from making collaboration easier.`,
        `During ${project}, our team was falling behind before the final presentation. My task was to coordinate a realistic recovery plan. I reviewed the remaining tasks with the group and identified which requirements were essential. I proposed smaller milestones and checked progress with each teammate. As a result, we delivered the essential work on time while clearly explaining what we had left out. I learned that raising a delay early gives a team more choices.`
      ],
      learning: [
        `During ${project}, a teammate told me that my explanation was difficult to follow. My task was to make the findings understandable for our presentation. I asked which parts were unclear and revised the explanation using one concrete example. I practised it with another teammate and checked what they understood. As a result, the team could explain the main finding consistently. I learned that useful feedback becomes more actionable when I ask for a specific example.`,
        `During ${project}, I made the mistake of assuming a requirement without checking it with the team. My task was to correct the affected work before the presentation. I explained the mistake, reviewed the requirement with a teammate and revised my part. As a result, we completed the corrected version before presenting it. I learned that next time I should confirm uncertain assumptions at the beginning and arrange an earlier review.`
      ]
    };
    if (number > 1 && number <= 3 && Object.prototype.hasOwnProperty.call(laterNarratives, focus)) return laterNarratives[focus][number - 2];
    return narratives[focus] || narratives.teamwork;
  }

  function getDemoFollowUp(answer, question) {
    const prompt = analyzeAnswer(answer).followUp;
    if (prompt.includes('one specific example')) return getDemoAnswer(question);
    if (prompt.includes('personally do')) return 'I personally organised a short meeting, asked each teammate about their priorities and documented the next steps. I chose this approach because we needed a shared understanding before doing more work.';
    if (prompt.includes('What happened after')) return 'As a result, we completed the agreed work before the presentation. I checked the outcome by reviewing the requirements with the team and asking whether anyone was still unclear about their part.';
    if (prompt.includes('responsible for')) return 'My responsibility was to coordinate the next stage and make sure the essential tasks were clear. I needed to help the team agree a realistic plan and check progress before the deadline.';
    if (prompt.includes('explain the context')) return 'This happened during a university group project shortly before our presentation. It mattered because the team depended on each person finishing their part, and a misunderstanding could delay the whole submission.';
    return 'Next time, I would check assumptions and agree responsibilities earlier instead of waiting for confusion to build up. In this role, I would apply the same lesson by asking clarifying questions at the start and arranging a short review before the deadline.';
  }

  return { roles, focuses, getQuestions, analyzeAnswer, getCoachReply, getDemoAnswer, getDemoFollowUp };
});
