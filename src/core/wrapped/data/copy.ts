// Every word the story shows. Data only: change wording here. `{x}` is filled in by content.ts.

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 0 = Sunday. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const COPY = {
  brand: 'amoeba wrapped',
  soFar: 'so far',
  partial: 'Based on part of your commits',
  publicOnly: 'Public activity only',
  exact: 'As GitHub’s own calendar counts it',
  visible: 'What your token can see',
  privateRepo: 'a private project',

  opening: { kicker: 'Your year in code', soFar: 'Your year in code, so far', hello: 'Press play' },
  total: { kicker: 'You showed up', contributions: ['contribution', 'contributions'], commits: ['commit', 'commits'], pulls: ['pull request', 'pull requests'], issues: ['issue', 'issues'] },
  heatmap: { kicker: 'Every day, drawn', unit: ['active day', 'active days'], alt: 'A calendar of your year' },
  streak: { kicker: 'Your longest streak', unit: ['day in a row', 'days in a row'], gap: 'Longest break: {n}', days: ['day', 'days'] },
  busiest: { kicker: 'Your biggest day', unit: ['contribution in one day', 'contributions in one day'], month: '{month} was your biggest month' },
  clock: {
    kicker: 'Your clock says you’re',
    night: 'a night owl',
    early: 'an early bird',
    morning: 'a morning coder',
    afternoon: 'an afternoon coder',
    evening: 'an evening coder',
    late: '{p}% between 10 pm and 5 am',
    dawn: '{p}% between 5 and 9 am',
    peak: 'Busiest hour: {hour}',
    zone: 'Some hours are UTC: many commits carry no time zone',
  },
  week: { kicker: 'Your weekly rhythm', weekend: 'of commits on weekends', top: '{day} is your day', only: 'was your day' },
  messages: {
    kicker: 'In your own words',
    fixes: ['commit said “fix”', 'commits said “fix”'],
    shortest: 'Shortest message',
    night: 'Latest night: {time}, {date}',
    written: ['message written', 'messages written'],
    private: 'Private messages are never shown',
  },
  repos: { one: 'Your top repository', many: 'Your top {n} repositories', share: '{p}% of your commits went into {name}', commits: ['commit', 'commits'] },
  languages: { kicker: 'Your genres this year', more: 'plus {n} more', note: 'By each repository’s main language', sized: 'By the size of the code you committed to' },
  pulls: { kicker: 'Teamwork', opened: ['pull request opened', 'pull requests opened'], merged: ['merged', 'merged'], issues: ['issue opened', 'issues opened'], reviews: ['review', 'reviews'] },
  opensource: { kicker: 'You gave to other people’s code', unit: ['repository that isn’t yours', 'repositories that aren’t yours'], commits: ['commit sent their way', 'commits sent their way'] },
  newrepos: { kicker: 'You planted something new', unit: ['new repository', 'new repositories'], star: 'Most starred', stars: ['star today', 'stars today'] },
  compare: { kicker: 'Next to {year}', up: 'more than {year}', down: 'quieter than {year}', same: 'the same pace as {year}', note: 'Public commits, pull requests and issues, as GitHub counts them', exact: 'From GitHub’s own contribution calendar', token: 'Commits, pull requests and issues, as GitHub counts them' },
  persona: { kicker: 'This year you were' },
  summary: {
    kicker: '{year}, wrapped',
    contributions: 'contributions',
    commits: 'commits',
    days: 'active days',
    streak: 'day streak',
    repos: 'repositories',
    language: 'Top language',
    repo: 'Top repository',
  },
} as const;
