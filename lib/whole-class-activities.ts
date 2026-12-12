// These teacher scripts are the default whole-class activities. Keep the
// teaching sequence and prompts here so the two Focus entry points stay aligned.
export const WHOLE_CLASS_ACTIVITY_GUIDANCE = `Whole-class early-years burst, 3–5 minutes. State one observable learning outcome on the exact objective. Open with an invitation most children can enter through their own experience, interests or choices. Let children point, gesture, show, draw or speak, and make room for a quick partner exchange when appropriate. Name the actual materials and a workable substitute where possible; do not assume supplies are available. Give three concrete moves: invite, model one example, then let children try or share. An example is optional, never the required topic. Include an accessible entry point and a deeper move on the same skill, based on readiness rather than age labels. Name what a teacher can see or hear. Treat gaps as opportunities to collect evidence, not as gaps in attainment.`;

export type WholeClassActivity = {
  title: string;
  learningAim: string;
  materials: string;
  steps: [invite: string, model: string, tryIt: string];
  questions: [string, string];
  support: string;
  stretch: string;
  notice: string;
};

export const wholeClassActivities = {
  research: {
    title: "Find out one more thing",
    learningAim: "Children use a factual source to find out something new about a topic they chose.",
    materials: "One illustrated nonfiction book with a useful page marked, or two clear factual photos. Offer topics your sources can answer, such as animals or dinosaurs.",
    steps: [
      "Ask, “What animal or dinosaur would you like to know more about?” Let children tell a partner one thing they know, or show it with a gesture or picture.",
      "Repeat one idea you heard and ask what else the class could find out. Open a marked page and show how a picture or caption gives information about a real animal.",
      "Invite children to look for one new detail. Hear two examples and name the source together: “We found that out by looking at …”",
    ],
    questions: ["What would you like to find out?", "What did the picture or book tell you that you didn’t already know?"],
    support: "Show a familiar story page and a factual page if both are available. Explain what each helps us do. Invite the child to point to one detail the factual page helped them notice.",
    stretch: "Let children choose their own question and find a fact. If a second source is available, ask what it adds or whether it agrees.",
    notice: "A child points to a relevant detail, shares a new fact or shows which source helped answer their question.",
  },
  sources: {
    title: "What does each source tell us?",
    learningAim: "Children compare two sources and show what each contributes to an answer.",
    materials: "A nonfiction page or factual photo plus a second source about the same topic, such as another photo, a real object or a short factual clip.",
    steps: [
      "Offer the topics your sources cover. Ask children to pick one they are curious about and tell or show a partner something they already know.",
      "Choose one question children can investigate with both sources. Model finding one clue in the first source, then look at the second source together.",
      "Invite pairs to show a clue from either source. Say what the two sources tell us together and whether the second added anything.",
    ],
    questions: ["Which clue is useful for our question?", "What did the second source tell us?"],
    support: "Look at one source first. Acknowledge a point, gesture or one-word answer, and name the clue the child found before looking together at the second source.",
    stretch: "Ask children to show where each detail came from, then share what the sources agree on or what is still unknown.",
    notice: "Children connect a clue to the question, identify its source or explain what the second source added.",
  },
  story: {
    title: "Who is in our story?",
    learningAim: "Children identify a character and show something that character does.",
    materials: "An illustrated story already in use, or a picture with two characters and one visible action.",
    steps: [
      "Open one picture and ask, “Who do you notice?” Let children point, name someone or show their partner what a character is doing.",
      "Point to one character and name an action from the page. Briefly show how that person or animal is part of the story.",
      "Invite children to choose a character and share an action by pointing, acting or telling. Listen to two different responses.",
    ],
    questions: ["Who is in this part of the story?", "What did they do?"],
    support: "Offer two characters to choose from and model one action for the child to point to or copy.",
    stretch: "Ask which character did what and how the picture or words helped them work it out.",
    notice: "A child distinguishes a character from other picture details and connects a character to an action.",
  },
  predictStory: {
    title: "What might happen next?",
    learningAim: "Children predict a next event and connect it to a clue in the story.",
    materials: "A short illustrated story with a stopping point before an event. Mark the page you will pause on.",
    steps: [
      "Pause at an interesting picture. Ask children to tell or show a partner what they think might happen next.",
      "Point to one clue, such as a character reaching for a door, and model a possible prediction based on what you see.",
      "Hear two predictions, then read or show the next page. Ask which clues helped, even when the story went another way.",
    ],
    questions: ["What might happen next?", "What in the picture or story made you think that?"],
    support: "Give two possible actions to point to, choose or act out, then name the clue together.",
    stretch: "Invite two plausible endings and ask children to give a different clue for each.",
    notice: "A child offers a possible next event, uses a clue or revises their idea after seeing the next page.",
  },
  sounds: {
    title: "Whose first sound matches?",
    learningAim: "Children hear and match the first sound in familiar spoken words.",
    materials: "Three familiar objects or pictures, two with the same first sound, such as a sock, spoon and cup.",
    steps: [
      "Invite children to name any object they recognise or show their partner how they use it.",
      "Say “sock” and “spoon”, gently emphasising the initial /s/. Show how you heard the same sound at the start.",
      "Say all three words again. Invite children to point to or say the two that start alike.",
    ],
    questions: ["Which two start the same way?", "What sound do you hear first?"],
    support: "Say two words aloud and repeat the first sounds slowly. Children can point to their choice.",
    stretch: "Invite children to suggest another familiar word beginning with the same sound and check it aloud together.",
    notice: "A child matches words by initial sound without relying on how the objects look.",
  },
  rhyme: {
    title: "Which words sound alike at the end?",
    learningAim: "Children notice when spoken words rhyme.",
    materials: "No materials needed. A quick drawing of a cat, hat and dog can help children follow the words.",
    steps: [
      "Invite children to tell a partner an animal they like or make its sound. Say that today you will play with the sounds in the words.",
      "Say ‘cat, hat’ and stretch the ending lightly. Then say ‘cat, dog’ and model listening for the ending that matches.",
      "Say ‘dog, log, cup’ and invite children to point to the matching picture, signal or say the pair.",
    ],
    questions: ["Which two words sound alike at the end?", "Can you think of another word that sounds like ‘cat’?"],
    support: "Repeat a pair with pictures or gestures and let the child signal whether the words sound alike.",
    stretch: "Let a child offer a rhyming word, including a playful made-up word, and check the ending together.",
    notice: "A child identifies or suggests a rhyme based on its ending sound.",
  },
  communication: {
    title: "Give a clue your partner can use",
    learningAim: "Children share a useful detail and listen for a detail that helps them respond.",
    materials: "Three familiar objects or drawings that differ clearly, such as a spoon, block and ball.",
    steps: [
      "Invite children to choose an object they know how to use and tell or show a partner one thing about it.",
      "Describe one object without naming it. Model a useful clue, such as ‘It’s round and you can roll it,’ then let children choose.",
      "Invite pairs to take turns giving one clue and pointing to their partner’s choice. Hear which clue was useful.",
    ],
    questions: ["What could you tell your partner to help them choose?", "Which clue helped you?"],
    support: "Offer a choice of two objects and let children gesture, give one word or copy a modelled clue.",
    stretch: "Ask children to find a clearer detail if the first clue could describe more than one object.",
    notice: "A child gives a relevant clue or responds to a detail their partner shared.",
  },
  marks: {
    title: "Leave a message for a friend",
    learningAim: "Children make a mark or picture to communicate an idea and share what it means.",
    materials: "Scrap paper and chunky crayons or pencils. A small whiteboard can replace paper.",
    steps: [
      "Ask children to think of something they like doing in the classroom. Let them show a partner with a gesture or a few words.",
      "Draw a quick mark or sketch for your own idea. Say what the message means and show how a friend could use it.",
      "Invite children to make one mark or sketch and show it to a partner. Ask the partner to check the meaning with the author.",
    ],
    questions: ["What could your mark help your friend know?", "How could you show that?"],
    support: "Offer a choice of what to draw, or make the first mark together. Let a child dictate their message.",
    stretch: "Invite children to add a detail, symbol or familiar letter that makes their message clearer.",
    notice: "A child makes a mark with an intended meaning and communicates that meaning to someone else.",
  },
  count: {
    title: "How many did you choose?",
    learningAim: "Children count a small set once per object and use the last number to say how many there are.",
    materials: "Up to five large blocks or other easy-to-move objects. Use fingers if objects are unavailable.",
    steps: [
      "Invite each child to show a small number with their fingers. Ask partners to notice if they chose the same number.",
      "Gather a small set to match one choice. Move each object as you count and say the total at the end.",
      "Invite children to choose another small set of fingers or objects and count it for a partner.",
    ],
    questions: ["How can we count each one once?", "How many are there altogether?"],
    support: "Use two or three objects, moving each one together as you say its number.",
    stretch: "Rearrange a set and ask children to check whether the total changed.",
    notice: "A child touches or moves one item per count and gives the final number as the total.",
  },
  shape: {
    title: "Find a shape that matches",
    learningAim: "Children recognise and match a shape by a visible feature.",
    materials: "A round lid, square card or triangular block. A quick drawing can stand in for an example.",
    steps: [
      "Ask children to choose a shape they notice in something nearby. Let them point, trace its edge in the air or describe it to a partner.",
      "Show one shape and trace its edge. Compare it with a classroom object that matches, naming a feature they share.",
      "Invite everyone to point to or draw a match. Look together at two suggestions, including one turned a different way.",
    ],
    questions: ["What do you notice about the edge?", "What makes these the same shape?"],
    support: "Offer two visibly different examples to choose from. Trace the matching edge together.",
    stretch: "Ask children to find the same shape at a different size or angle and show the feature that stays the same.",
    notice: "A child matches or identifies a shape using its outline, sides, curves or corners.",
  },
  measure: {
    title: "Which reaches further?",
    learningAim: "Children compare lengths by lining up objects at the same starting point.",
    materials: "Two different-length objects of the same kind, such as ribbons, pencils or strips of paper.",
    steps: [
      "Invite pairs to point to one thing that looks long and one that looks short. Hear two suggestions.",
      "Show your two objects with uneven starts, then line them up from the same point and model checking which reaches further.",
      "Let children choose which reaches further and show a partner where to look to check.",
    ],
    questions: ["Where should both objects start?", "Which reaches further from there?"],
    support: "Line up the starting ends together and let children point to the other end.",
    stretch: "Ask children to explain why the comparison changes when only one starting end is moved.",
    notice: "A child aligns the starts or uses the far ends to explain the comparison.",
  },
  units: {
    title: "How many blocks long?",
    learningAim: "Children measure a length with repeated equal-sized informal units.",
    materials: "One short book or paper strip and several same-sized blocks or paper squares.",
    steps: [
      "Invite children to guess how many blocks might fit along the edge. Let them show their guess with fingers or tell a partner.",
      "Model laying identical blocks end to end, starting at one edge and leaving no gaps.",
      "Give children a chance to place or count the units, then compare the measured length with their guesses.",
    ],
    questions: ["Where should the first block go?", "What happens if we leave gaps?"],
    support: "Mark the starting point and place the first block together.",
    stretch: "Invite children to measure a second object and explain why they used the same size blocks.",
    notice: "A child repeats the same unit along the length, places units end to end or reports a count of the units.",
  },
  pattern: {
    title: "What comes next in our pattern?",
    learningAim: "Children recognise and continue a repeating sequence.",
    materials: "No objects needed. Use two accessible actions, such as touch knees and wave, or draw two marks.",
    steps: [
      "Invite children to suggest a small action they can show from their spot. Choose two different suggestions.",
      "Perform the two actions twice in the same order. Pause and ask what comes next.",
      "Invite pairs to continue the pattern or show the next action. Repeat it once together to check.",
    ],
    questions: ["Which part keeps repeating?", "What comes next and how do you know?"],
    support: "Show the two actions slowly or represent them with two pictures.",
    stretch: "Let a pair create another repeating pattern and invite others to continue it.",
    notice: "A child anticipates the next element or identifies the repeating part.",
  },
  sort: {
    title: "What could go together?",
    learningAim: "Children group objects by a shared feature and show or explain their rule.",
    materials: "Four to six large, varied objects, such as blocks or crayons, that can be grouped in more than one way.",
    steps: [
      "Show the objects and invite children to pick two they think could go together. Ask partners to share their choices.",
      "Model one rule, such as grouping by colour. Place a third object and say why it belongs or does not.",
      "Invite children to sort a few items using their own rule, then show how a partner could check it.",
    ],
    questions: ["What do your objects have in common?", "Could we group the same objects another way?"],
    support: "Offer two obvious choices and name the feature while children point.",
    stretch: "Challenge children to explain a group using two features or to sort the same set by another rule.",
    notice: "A child consistently groups by a feature or explains why an item belongs.",
  },
  science: {
    title: "What moves differently?",
    learningAim: "Children make a prediction, try a simple test and describe what happened.",
    materials: "A low ramp made from stiff card or a book, plus a round object and a block large enough to handle safely.",
    steps: [
      "Ask children to recall something they have seen roll or slide. Invite them to show the movement with their hands.",
      "Choose an object, ask for a prediction and release it gently. Show where you started so you can use the same spot again.",
      "Test the other object. Invite children to point, gesture or tell a partner what happened and what they want to test next.",
    ],
    questions: ["How do you think it will move?", "What did you see that you didn’t expect?"],
    support: "Offer ‘roll’ and ‘slide’ as choices and model the movements with your hands.",
    stretch: "Invite children to change one thing, such as the object, and explain what should stay the same.",
    notice: "A child makes a prediction, compares what happened or proposes a change to test.",
  },
  livingThings: {
    title: "What changed as it grew?",
    learningAim: "Children notice and describe one visible change as a living thing grows.",
    materials: "Two clear pictures of the same kind of plant or animal at different stages, from a book or from the class’s own observations.",
    steps: [
      "Ask children to share a plant or animal they have seen grow, or choose something in the pictures that they want to look at.",
      "Place the pictures side by side. Point to one feature that changed, such as a seedling gaining leaves, and describe what you can see in each picture.",
      "Invite pairs to point to or describe another change. Put the pictures in order and hear one clue that supports the order.",
    ],
    questions: ["What stayed the same and what changed?", "Which one came first? What clue helps you decide?"],
    support: "Show one feature at a time. Let children point to the picture with that feature.",
    stretch: "Ask children what they think the next stage might look like and what picture or observation would help them check.",
    notice: "A child shows a change in size or features, or uses an observed difference to place the pictures in order.",
  },
  design: {
    title: "Make a bridge for something you choose",
    learningAim: "Children try a simple design and change one feature after testing it.",
    materials: "Two sturdy blocks, a short strip of stiff card and one small classroom object large enough to handle safely.",
    steps: [
      "Invite children to imagine something that needs to get across a gap. They can name a toy, show how it might move or share an idea with a partner.",
      "Put a card across two blocks. Place the chosen object on it and notice what happens. If needed, make the space between the supports smaller.",
      "Invite children to suggest one change and test it together. Ask them to show which part helped.",
    ],
    questions: ["What could we change so it holds?", "How will we know the change helped?"],
    support: "Offer two positions for one block. Let children point and help move it.",
    stretch: "Invite an explanation of why their change helped or one more improvement to test.",
    notice: "A child suggests, tries or explains a change in response to what happened.",
  },
  art: {
    title: "How can a line show a feeling?",
    learningAim: "Children choose and use a line or gesture to express an idea.",
    materials: "Paper and chunky crayons. Draw in the air if drawing materials are unavailable.",
    steps: [
      "Invite children to choose a movement or feeling. They can show it with their hands or tell a partner.",
      "Make one line for your own idea, such as a zigzag for a fast movement. Describe what your line shows without asking everyone to copy it.",
      "Invite children to make and show their own line. Hear two interpretations and let the artists explain or gesture their idea.",
    ],
    questions: ["What kind of line could show your idea?", "What would you change to show it moving more slowly?"],
    support: "Show two line gestures and let children choose, imitate or invent one.",
    stretch: "Invite children to change one feature of their line and explain how it changes what it expresses.",
    notice: "A child chooses a mark, varies it intentionally or communicates the idea behind it.",
  },
  rhythm: {
    title: "Make a sound pattern we can join",
    learningAim: "Children listen for and repeat a short beat or rhythm.",
    materials: "No instruments needed. Use claps, taps, gestures or quiet vocal sounds.",
    steps: [
      "Invite children to choose a sound they can make from their spot or show a movement for it.",
      "Use two suggested sounds to demonstrate a short rhythm, then invite children to echo it in whatever way they can.",
      "Invite one pair to lead a new rhythm and give everyone a chance to listen and repeat it.",
    ],
    questions: ["What did you hear first?", "Can you make a rhythm we can copy?"],
    support: "Use a single sound with a visible gesture and a slow, steady beat.",
    stretch: "Invite children to repeat or invent a different order while keeping a steady beat.",
    notice: "A child joins the beat, repeats the order of sounds or leads a short rhythm for others.",
  },
  social: {
    title: "What could work for both of us?",
    learningAim: "Children recognise two different wishes and suggest a way to continue together.",
    materials: "One classroom object and two toy figures. Use two hands as characters if figures are unavailable.",
    steps: [
      "Invite children to show something they enjoy sharing with a friend. Let them point or tell a partner.",
      "Use two characters who want the same object. Say what each character wants and model asking for an idea.",
      "Hear two suggestions, try one with the characters and ask whether it helps both of them.",
    ],
    questions: ["What does each person want?", "What could help both keep playing?"],
    support: "Offer two simple choices, such as taking turns or using it together. Let children show one with the figures.",
    stretch: "Ask children to explain whose needs their idea meets or what to try if the first idea fails.",
    notice: "A child acknowledges another perspective or proposes a response that includes both people.",
  },
  movement: {
    title: "Choose a movement and pass it on",
    learningAim: "Children choose a movement they can control and adapt it to a cue.",
    materials: "Clear space beside each child. Use seated hand or arm movements if space or mobility is limited.",
    steps: [
      "Invite children to choose a movement they can show from their spot. Have partners show each other one idea.",
      "Model one suggested movement first slowly and then with a pause. Invite children to try their own movement with the same cue.",
      "Ask children to choose a way to change their movement, then show or explain what helped them stay in control.",
    ],
    questions: ["How could you do that more slowly?", "What helps you stop or change direction?"],
    support: "Offer one movement and one cue, with a seated or smaller version if helpful.",
    stretch: "Invite children to combine two movements they can already do and respond to the pause cue.",
    notice: "A child starts, stops or adapts a movement in a controlled way.",
  },
  thinking: {
    title: "Which idea would you try?",
    learningAim: "Children choose between two approaches and use what happens to explain or revise their choice.",
    materials: "Three large blocks and a flat surface. Use three folded paper pieces if blocks are unavailable.",
    steps: [
      "Ask children where they have seen something stacked. Let them point, gesture or tell a partner.",
      "Show two ways to stack the blocks, with a wider or narrower base. Ask which they would test first and why.",
      "Try both. Invite children to point to what made a difference, or change their first choice after seeing what happened.",
    ],
    questions: ["Which would you try first?", "What happened that makes you think that?"],
    support: "Offer one visible contrast and let children select it by pointing before you name what they saw.",
    stretch: "Ask children to propose another way to test their idea or explain why they changed their answer.",
    notice: "A child selects an approach, uses a visible clue or revises a choice after a test.",
  },
} satisfies Record<string, WholeClassActivity>;

export type WholeClassActivityKey = keyof typeof wholeClassActivities;

const objectiveMatches: [WholeClassActivityKey, RegExp][] = [
  ["predictStory", /(?:predict|anticipate).*(?:stor|end|next|character)|(?:stor|end|character).*predict/i],
  ["sources", /(?:two|multiple|different|more than one).{0,24}(?:source|reference)|(?:compare|combine|consult|cross.check).{0,24}sources/i],
  ["research", /non.?fiction|informational texts?|(?:information|media|digital) literacy|gather.{0,24}information|(?:find|seek|locate|retrieve|evaluate|use).{0,24}(?:information|sources)|research/i],
  ["story", /stor(?:y|ies|ytell)|characters?|narrative|retell/i],
  ["rhyme", /rhym/i],
  ["sounds", /phon|letter sounds?|initial sounds?|sound awareness/i],
  ["marks", /mark.mak|draw.{0,20}(?:idea|meaning)|writ.{0,18}(?:communicat|message|meaning)|represent.{0,24}(?:symbol|mark)/i],
  ["units", /non.standard measur|measur.{0,28}(?:unit|block|length|height)|(?:unit|block).{0,24}measur/i],
  ["measure", /length|longer|shorter|height|taller|measur/i],
  ["shape", /shape|geometr|side.{0,16}corner/i],
  ["pattern", /pattern|repeating sequence/i],
  ["sort", /sort|classif|group.{0,18}(?:characteristic|attribute|feature)/i],
  ["count", /count|number sense|how many|numeral|quantit/i],
  ["design", /design|construct|build.{0,20}(?:structure|model)|prototype|engineering/i],
  ["livingThings", /life.?cycl|living things?.{0,25}(?:grow|chang)|plant.{0,20}grow|stag(?:e|es).{0,22}growth/i],
  ["science", /experiment|ramp|roll|slid(?:e|ing)|(?:scientific|science) enquiry|\binvestigat(?:e|ion).{0,30}(?:material|movement|motion)/i],
  ["art", /visual art|express.{0,28}(?:draw|paint|line|mark)|(?:draw|paint|line).{0,28}express|illustrat|collage|artistic/i],
  ["rhythm", /rhythm|musical beat|steady beat|echo.{0,18}(?:sound|music)/i],
  ["social", /negotiat|compromis|cooperat|sharing|turn.tak|perspective|feeling|emotion|social problem/i],
  ["movement", /balance|hop|gross.motor|mov(?:e|ement)|coordinat/i],
  ["communication", /listen|exchang.{0,15}information|communicat|conversat|describ/i],
  ["thinking", /reason|critical thinking|solve.{0,14}problem|problem.solv|test.{0,16}idea/i],
];

export function wholeClassActivityKey(area: string, objective: string): WholeClassActivityKey | null {
  const areaHint = /information literacy|research/i.test(area) ? "research"
    : null;
  return objectiveMatches.find(([, pattern]) => pattern.test(objective))?.[0] ?? areaHint;
}
