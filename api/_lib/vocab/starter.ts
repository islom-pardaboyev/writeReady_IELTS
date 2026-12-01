import type { VocabTopic } from './types.js';

/**
 * The topics students see until the admin adds topics to `vocab_topics`.
 * Exam questions need question bank ids, so the starter topics have none;
 * the admin attaches them.
 */
export const STARTER_TOPICS: VocabTopic[] = [
  {
    id: 'environment',
    name: 'Environment',
    order: 1,
    tint: '#CFE8D6',
    words: [
      { word: 'mitigate', pos: 'verb', meaning: 'To make something bad less severe or harmful.', example: 'Planting trees can help [mitigate] the impact of urban heat.', warning: 'Don’t confuse with “militate” (to work against). You mitigate an effect, not a problem’s cause.' },
      { word: 'sustainable', pos: 'adj', meaning: 'Able to continue over time without damaging the environment.', example: 'Cities need more [sustainable] forms of transport.', warning: 'Overused in essays. Pair it with a specific noun: sustainable farming, sustainable energy.' },
      { word: 'deplete', pos: 'verb', meaning: 'To use up a supply of something so that little is left.', example: 'Overfishing has [depleted] stocks in the North Sea.', warning: 'You deplete resources, not pollution. ✗ “deplete the pollution”.' },
      { word: 'detrimental', pos: 'adj', meaning: 'Causing harm or damage.', example: 'Air pollution is [detrimental] to public health.', warning: 'Always followed by “to”: detrimental to, not detrimental for.' },
      { word: 'emissions', pos: 'noun · plural', meaning: 'Gases or substances released into the air.', example: 'Carbon [emissions] rose by 2% last year.', warning: 'Usually plural in this meaning. ✗ “an emission of cars”.' },
      { word: 'renewable', pos: 'adj', meaning: 'Coming from a source that does not run out, such as wind or sunlight.', example: 'The country now gets half its power from [renewable] sources.', warning: '“Renewable energy” is uncountable. ✗ “a renewable energy”.' },
    ],
    abc: [
      { sentence: 'Governments must act now to ___ the effects of climate change.', options: ['mitigate', 'deplete', 'sustain'], answer: 0, explain: '“Mitigate” = make less severe. Perfect for talking about effects.' },
      { sentence: 'Overfishing has ___ fish stocks in many seas.', options: ['mitigated', 'depleted', 'emitted'], answer: 1, explain: 'You deplete a supply: fish stocks, water, forests.' },
      { sentence: 'Smoking is ___ to your health.', options: ['sustainable', 'renewable', 'detrimental'], answer: 2, explain: '“Detrimental to” = harmful to.' },
      { sentence: 'Factories must cut their carbon ___ by half.', options: ['emissions', 'resources', 'habitats'], answer: 0, explain: 'Emissions are the gases a factory or car releases.' },
      { sentence: 'Solar and wind are ___ sources of energy.', options: ['detrimental', 'renewable', 'depleted'], answer: 1, explain: 'Renewable sources do not run out.' },
    ],
    stories: [
      {
        title: 'The town by the river',
        text: 'For decades, the factory on the hill {} the local forest for timber. Its chimneys released thick {} into the air, which proved {} to the health of everyone in the valley. Today, the town runs on solar power and has become a model of {} living.',
        blanks: [
          { options: ['depleted', 'mitigated', 'sustained'], answer: 0 },
          { options: ['emissions', 'resources', 'habitats'], answer: 0 },
          { options: ['sustainable', 'detrimental', 'renewable'], answer: 1 },
          { options: ['sustainable', 'depleted', 'harmful'], answer: 0 },
        ],
      },
    ],
    exam: [],
  },
  {
    id: 'education',
    name: 'Education',
    order: 2,
    tint: '#DCE3FB',
    words: [
      { word: 'curriculum', pos: 'noun', meaning: 'The subjects taught in a school or on a course.', example: 'Coding should be part of the national [curriculum].', warning: 'The plural is “curricula” or “curriculums”. ✗ “curriculas”.' },
      { word: 'compulsory', pos: 'adj', meaning: 'Required by a rule or law.', example: 'Education is [compulsory] until the age of sixteen.', warning: 'Use it for rules, not people: a subject is compulsory, a student is not.' },
      { word: 'tuition', pos: 'noun', meaning: 'Teaching, or the money paid for it.', example: 'Many students cannot afford university [tuition] fees.', warning: 'Uncountable. ✗ “a tuition”, ✗ “tuitions”.' },
      { word: 'literacy', pos: 'noun', meaning: 'The ability to read and write.', example: 'Adult [literacy] rates have risen sharply.', warning: 'Also used for other skills: digital literacy, financial literacy.' },
      { word: 'vocational', pos: 'adj', meaning: 'Teaching the skills needed for a particular job.', example: '[Vocational] courses prepare students for work as electricians or nurses.', warning: 'Not the same as “vacation”. Vocational training, vocational qualifications.' },
      { word: 'cultivate', pos: 'verb', meaning: 'To develop a skill or quality through effort.', example: 'Schools should [cultivate] critical thinking, not memorisation.', warning: 'You cultivate a skill, a habit or a relationship, not a person.' },
    ],
    abc: [
      { sentence: 'History is a ___ subject in most schools.', options: ['compulsory', 'vocational', 'literate'], answer: 0, explain: '“Compulsory” = required by the rules.' },
      { sentence: 'University ___ fees have tripled in ten years.', options: ['literacy', 'tuition', 'curriculum'], answer: 1, explain: 'Tuition fees are the money paid for teaching.' },
      { sentence: 'Not everyone wants to go to university; ___ training suits many young people.', options: ['compulsory', 'cultivated', 'vocational'], answer: 2, explain: 'Vocational training teaches the skills for a job.' },
      { sentence: 'Reading to children every day improves their ___.', options: ['literacy', 'tuition', 'curriculum'], answer: 0, explain: 'Literacy is the ability to read and write.' },
    ],
    stories: [
      {
        title: 'A new kind of school',
        text: 'The village school rewrote its {} last year. Coding became {} for every pupil, and older students could choose {} courses in carpentry or nursing. The head teacher says the goal is to {} curiosity, not just pass exams.',
        blanks: [
          { options: ['curriculum', 'tuition', 'literacy'], answer: 0 },
          { options: ['compulsory', 'vocational', 'literate'], answer: 0 },
          { options: ['vocational', 'compulsory', 'curricular'], answer: 0 },
          { options: ['cultivate', 'deplete', 'mitigate'], answer: 0 },
        ],
      },
    ],
    exam: [],
  },
  {
    id: 'technology',
    name: 'Technology',
    order: 3,
    tint: '#E4DDFB',
    words: [
      { word: 'automation', pos: 'noun', meaning: 'The use of machines or computers to do work people used to do.', example: '[Automation] has replaced many factory jobs.', warning: 'Uncountable. ✗ “an automation”.' },
      { word: 'obsolete', pos: 'adj', meaning: 'No longer used because something newer exists.', example: 'Fax machines are almost [obsolete] today.', warning: 'Something becomes obsolete; it is not “obsoleted”.' },
      { word: 'innovation', pos: 'noun', meaning: 'A new idea, method or product.', example: 'Government funding drives [innovation] in medicine.', warning: 'Countable for one invention (an innovation), uncountable for the process.' },
      { word: 'reliance', pos: 'noun', meaning: 'Depending on someone or something.', example: 'Our [reliance] on smartphones is growing.', warning: 'Always “reliance on”, not “reliance to”.' },
      { word: 'surveillance', pos: 'noun', meaning: 'Careful watching of people, often by the police or government.', example: 'Cameras have made [surveillance] part of daily life.', warning: 'Spelling: two l’s, “-ance”. Uncountable.' },
      { word: 'unprecedented', pos: 'adj', meaning: 'Never having happened before.', example: 'The internet gave people [unprecedented] access to information.', warning: 'Strong word. Use it only for something truly new.' },
    ],
    abc: [
      { sentence: 'Many cashiers lost their jobs because of ___.', options: ['automation', 'reliance', 'surveillance'], answer: 0, explain: 'Automation = machines doing work people used to do.' },
      { sentence: 'Video tapes became ___ when DVDs appeared.', options: ['unprecedented', 'obsolete', 'innovative'], answer: 1, explain: 'Obsolete = no longer used because something newer exists.' },
      { sentence: 'Our growing ___ on social media worries psychologists.', options: ['innovation', 'reliance', 'automation'], answer: 1, explain: '“Reliance on” = depending on.' },
      { sentence: 'Smartphones spread at an ___ speed.', options: ['obsolete', 'unprecedented', 'automated'], answer: 1, explain: 'Unprecedented = never happened before.' },
    ],
    stories: [
      {
        title: 'The last bookshop',
        text: 'When e-readers arrived, many said paper books would soon be {}. Online shops grew at an {} rate, and our {} on screens grew with them. Yet the little bookshop survived through {}: it opened a café and ran writing classes.',
        blanks: [
          { options: ['obsolete', 'innovative', 'reliant'], answer: 0 },
          { options: ['unprecedented', 'obsolete', 'automated'], answer: 0 },
          { options: ['reliance', 'surveillance', 'innovation'], answer: 0 },
          { options: ['innovation', 'automation', 'reliance'], answer: 0 },
        ],
      },
    ],
    exam: [],
  },
  {
    id: 'health',
    name: 'Health',
    order: 4,
    tint: '#FBDDE0',
    words: [
      { word: 'sedentary', pos: 'adj', meaning: 'Involving a lot of sitting and little exercise.', example: 'Office workers often lead [sedentary] lives.', warning: 'A sedentary lifestyle, sedentary job. Not used for people directly in formal writing.' },
      { word: 'obesity', pos: 'noun', meaning: 'Being very overweight in a way that harms health.', example: 'Childhood [obesity] has doubled since 1990.', warning: 'Uncountable. The adjective is “obese”.' },
      { word: 'preventive', pos: 'adj', meaning: 'Meant to stop something bad from happening.', example: '[Preventive] medicine saves money in the long run.', warning: '“Preventative” also exists, but “preventive” is more common in formal writing.' },
      { word: 'well-being', pos: 'noun', meaning: 'Being healthy, happy and comfortable.', example: 'Exercise improves mental [well-being].', warning: 'Uncountable. ✗ “a well-being”.' },
      { word: 'epidemic', pos: 'noun', meaning: 'A disease or problem that spreads quickly to many people.', example: 'Some doctors call loneliness a modern [epidemic].', warning: 'Pandemic = across many countries. Epidemic = in one area or group.' },
      { word: 'alleviate', pos: 'verb', meaning: 'To make pain or a problem less bad.', example: 'Regular walks can [alleviate] stress.', warning: 'You alleviate pain or a problem, not a person.' },
    ],
    abc: [
      { sentence: 'Sitting at a desk all day is a ___ habit.', options: ['preventive', 'sedentary', 'epidemic'], answer: 1, explain: 'Sedentary = lots of sitting, little exercise.' },
      { sentence: 'Sugar taxes aim to reduce ___ among children.', options: ['obesity', 'well-being', 'alleviation'], answer: 0, explain: 'Obesity = being very overweight in a harmful way.' },
      { sentence: 'Free check-ups are a form of ___ healthcare.', options: ['sedentary', 'obese', 'preventive'], answer: 2, explain: 'Preventive care stops illness before it starts.' },
      { sentence: 'Painkillers can ___ the symptoms but not cure the disease.', options: ['alleviate', 'deplete', 'cultivate'], answer: 0, explain: 'Alleviate = make pain or a problem less bad.' },
    ],
    stories: [
      {
        title: 'Walking to work',
        text: 'Doctors warned that {} lifestyles were causing an {} of heart disease in the city. The council built safe bike lanes as a {} measure. A year later, surveys showed better mental {} among commuters.',
        blanks: [
          { options: ['sedentary', 'preventive', 'obese'], answer: 0 },
          { options: ['epidemic', 'obesity', 'alleviation'], answer: 0 },
          { options: ['preventive', 'sedentary', 'epidemic'], answer: 0 },
          { options: ['well-being', 'obesity', 'epidemic'], answer: 0 },
        ],
      },
    ],
    exam: [],
  },
];
