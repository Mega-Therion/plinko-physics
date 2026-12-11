// Einstein R02 lesson copy. R07 is an unresolved conflicting reference and
// must not be substituted unless the row reconciliation changes this record.

export const EINSTEIN_R02_LESSON = {
  sourceRow: 'R02',
  title: 'Einstein — read one fresh drop',
  intro: 'Use this fresh drop to see how one run is recorded. The board shows a path, the selected data, and the result stored for this row.',
  reconciliationNote: 'R02 remains the source row for this lesson unless the R07-vs-R02 reconciliation changes that decision.',
  steps: [
    {
      title: 'Find the row',
      prompt: 'Open the fresh-drop row R02.',
      helper: 'Check the row identifier before you continue. This lesson is using R02.',
    },
    {
      title: 'Watch the disk move',
      prompt: 'Follow the disk across the board.',
      helper: 'The selected physics engine handles motion and bounce. The existing gate decides where the disk stops when the math and physics agree with the data.',
    },
    {
      title: 'Inspect the recorded data',
      prompt: 'Open the Data tab and review the values saved for R02.',
      helper: 'These are the values recorded for this run. A missing value appears as Not recorded.',
    },
    {
      title: 'Read the outcome',
      prompt: 'Open the Outcome tab.',
      helper: 'Compare the displayed result with the R02 record. The outcome card describes this run and its recorded data.',
    },
    {
      title: 'Keep the claim in scope',
      prompt: 'What can one fresh drop tell you?',
      helper: 'It lets you inspect one run and its recorded data. One drop does not count as a complete theory.',
    },
  ],
  completion: 'Lesson complete. R02 remains the source row for this lesson unless the R07-vs-R02 reconciliation changes that decision.',
};
