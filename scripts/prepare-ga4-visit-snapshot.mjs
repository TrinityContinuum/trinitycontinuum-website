// Read-only GA4 aggregate refresh preparation. Run only with an authorized
// short-lived OAuth token with analytics.readonly scope. No automatic publishing.
import { writeFileSync } from 'node:fs';
const { GA4_PROPERTY_ID:property, GA4_ACCESS_TOKEN:token, GA4_START_DATE:start, GA4_END_DATE:end }=process.env;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
if(!/^\d+$/.test(property||'')||!token||!date(start)||!date(end)||start>end||end>=new Date().toISOString().slice(0,10))throw Error('Authorized property, token and verified complete-day reporting dates required');
const response=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({dateRanges:[{startDate:start,endDate:end}],metrics:[{name:'sessions'},{name:'totalUsers'},{name:'screenPageViews'}],dimensionFilter:{filter:{fieldName:'hostName',inListFilter:{values:['trinitycontinuum.com','www.trinitycontinuum.com'],caseSensitive:false}}},keepEmptyRows:true})});
if(!response.ok)throw Error('GA4 report unavailable: HTTP '+response.status);
const report=await response.json();
if(report.metadata?.subjectToThresholding||report.metadata?.dataLossFromOtherRow||report.metadata?.samplingMetadatas?.length||report.metadata?.emptyReason||report.rows?.length!==1)throw Error('Report incomplete or ambiguous; manual review required');
if(report.metricHeaders?.map(x=>x.name).join(',')!=='sessions,totalUsers,screenPageViews')throw Error('Unexpected report metrics');
const raw=report.rows[0].metricValues?.map(x=>x.value);
if(raw?.length!==3||raw.some(x=>!/^\d+$/.test(x)||!Number.isSafeInteger(Number(x))))throw Error('Invalid aggregate values');
const [sessions,totalUsers,views]=raw.map(Number);
const candidate={status:'pending_review',metric:'GA4 sessions',sessions,start,end,timezone:report.metadata?.timeZone??null,source:'GA4 Data API',coverage:'Optional analytics; excludes unrecorded traffic.'};
writeFileSync('verified-visits.candidate.json',JSON.stringify(candidate,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({sessions,totalUsers,views,start,end,timezone:candidate.timezone,publication:'NOT AUTHORIZED; candidate only'}));
