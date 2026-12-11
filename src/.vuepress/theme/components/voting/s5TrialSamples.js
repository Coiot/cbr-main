import { trialWeeks } from '../../../../shared/seasonVoting.mjs';
import seed from '../../../../../supabase/sql/season-voting-s5-trial.sql?raw';
export { historicalCandidates, historicalCount, historicalReplay } from './s5HistoricalResults.js';

export const regions = JSON.parse(seed.split('$roster$')[1]).map(region => ({ ...region, accepting_votes:true, week_number:trialWeeks.findIndex(week => week.numbers.includes(region.number)) + 1 }));
