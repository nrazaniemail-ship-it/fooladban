import type {EvidenceRow,MarketRow,ObservationRow} from "../data/market-api";
export type TradeAction="BUY"|"SELL"|"NO_SIGNAL";
export type OpportunityReason={domain:string;direction:"bullish"|"bearish"|"mixed";score:number;sourceCount:number;independentGroups:number;summary:string};
export type TradingOpportunity={productKey:string;productName:string;action:TradeAction;buyScore:number;sellScore:number;confidence:number;risk:"LOW"|"MEDIUM"|"HIGH"|"UNASSESSED";currentPrice:number|null;historicalMedian:number|null;discountPremiumPct:number|null;volatilityPct:number|null;sourceCount:number;observationCount:number;independentSources:number;domainCoverage:string[];reasons:OpportunityReason[];asOf:number;validUntil:number;horizonDays:number|null;blockedReasons:string[];policyVersion:string};
export type OpportunityPolicy={minHistoryPerSource:number;minComparableSources:number;minIndependentGroups:number;minDomains:number;maxPriceAgeMs:number;maxEvidenceAgeMs:number;minConfidence:number;minScore:number;minScoreMargin:number};
export const DEFAULT_OPPORTUNITY_POLICY:OpportunityPolicy={minHistoryPerSource:5,minComparableSources:2,minIndependentGroups:3,minDomains:3,maxPriceAgeMs:48*60*60*1000,maxEvidenceAgeMs:14*24*60*60*1000,minConfidence:65,minScore:65,minScoreMargin:12};
const DOMAIN_WEIGHT:Record<EvidenceRow["domain"],number>={supply:1.15,demand:1.15,landed_cost:0.9,cross_commodity:0.85,event:0.9};
const LABEL:Record<EvidenceRow["domain"],string>={supply:"عرضه و تولید",demand:"تقاضا و مصرف",landed_cost:"هزینه تمام‌شده",cross_commodity:"کامودیتی‌های مرتبط",event:"رخدادهای زنجیره تأمین"};
function time(value:number|string|null|undefined):number{if(value===null||value===undefined||value==="")return NaN;const n=typeof value==="number"?value:Number(value);if(Number.isFinite(n))return n<10_000_000_000?n*1000:n;const parsed=Date.parse(String(value));return Number.isFinite(parsed)?parsed:NaN;}
function median(values:number[]):number{const sorted=[...values].filter(Number.isFinite).sort((a,b)=>a-b);if(!sorted.length)return NaN;const mid=sorted.length>>1;return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;}
function std(values:number[]):number{if(values.length<2)return 0;const avg=values.reduce((a,b)=>a+b,0)/values.length;return Math.sqrt(values.reduce((s,v)=>s+(v-avg)**2,0)/(values.length-1));}
function direction(row:EvidenceRow):"bullish"|"bearish"|"mixed"|null{const p=row.payload||{};const raw=String(p.direction??p.price_direction??p.impact_direction??p.market_impact??"").toLowerCase().trim();if(["bullish","positive","up","increase","tightening","shortage","cost_up","demand_up","supply_down","افزایشی","صعودی","مثبت","کاهشی_عرضه","افزایش_تقاضا"].includes(raw))return"bullish";if(["bearish","negative","down","decrease","loosening","surplus","cost_down","demand_down","supply_up","کاهشی","نزولی","منفی","افزایش_عرضه","کاهش_تقاضا"].includes(raw))return"bearish";if(["mixed","uncertain","neutral","متناقض","نامشخص","خنثی"].includes(raw))return"mixed";return null;}
function summarize(row:EvidenceRow):string{const p=row.payload||{};for(const key of ["summary","description","title","headline","details","text"]){const value=p[key];if(typeof value==="string"&&value.trim())return value.trim().slice(0,240);}return LABEL[row.domain];}
function blank(productKey:string,name:string,now:number,policy:OpportunityPolicy,blocked:string[]):TradingOpportunity{return{productKey,productName:name,action:"NO_SIGNAL",buyScore:0,sellScore:0,confidence:0,risk:"UNASSESSED",currentPrice:null,historicalMedian:null,discountPremiumPct:null,volatilityPct:null,sourceCount:0,observationCount:0,independentSources:0,domainCoverage:[],reasons:[],asOf:now,validUntil:now+Math.min(policy.maxPriceAgeMs,policy.maxEvidenceAgeMs),horizonDays:null,blockedReasons:blocked,policyVersion:"trade-opportunity-v1.0.0"};}
export function evaluateTradingOpportunities(input:{market:MarketRow[];observations:ObservationRow[];evidence:EvidenceRow[];now?:number;policy?:Partial<OpportunityPolicy>}):TradingOpportunity[]{const now=input.now??Date.now(),policy={...DEFAULT_OPPORTUNITY_POLICY,...input.policy};const productKeys=[...new Set(input.market.map(x=>x.product_key).filter(Boolean))];return productKeys.map(productKey=>{
 const currentRows=input.market.filter(row=>row.product_key===productKey&&Number(row.irr_per_kg)>0&&time(row.observed_at)>0).sort((a,b)=>time(b.observed_at)-time(a.observed_at));
 const name=currentRows[0]?.product_name||productKey;const blocked:string[]=[];
 const freshCurrent=currentRows.filter(row=>now-time(row.observed_at)<=policy.maxPriceAgeMs&&now-time(row.observed_at)>=0);
 const basisKey=(row:MarketRow)=>[row.source_kind,row.market||"",row.delivery||"",row.tax_basis||""].join("|");
 const basisCounts=new Map<string,number>();for(const row of freshCurrent)basisCounts.set(basisKey(row),(basisCounts.get(basisKey(row))||0)+1);
 const selectedBasis=[...basisCounts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
 const comparable=selectedBasis?freshCurrent.filter(row=>basisKey(row)===selectedBasis):[];
 const currentPrice=median(comparable.map(row=>Number(row.irr_per_kg)));
 const sourceIds=[...new Set(comparable.map(row=>row.source_id))];
 const series=sourceIds.map(sourceId=>input.observations.filter(row=>row.product_key===productKey&&row.source_id===sourceId&&Number(row.irr_per_kg)>0&&time(row.observed_at)>0&&time(row.observed_at)<=now).sort((a,b)=>time(a.observed_at)-time(b.observed_at)).slice(-90)).filter(rows=>rows.length>=policy.minHistoryPerSource);
 const historicalMedian=median(series.map(rows=>median(rows.map(row=>Number(row.irr_per_kg)))));
 const historicalValues=series.flatMap(rows=>rows.map(row=>Number(row.irr_per_kg)));
 const volatilityPct=historicalValues.length>1&&historicalMedian>0?std(historicalValues)/historicalMedian*100:null;
 const lastPriceAt=comparable.length?Math.max(...comparable.map(row=>time(row.observed_at))):NaN;
 const historyCount=series.reduce((sum,rows)=>sum+rows.length,0);
 const discountPremiumPct=currentPrice>0&&historicalMedian>0?(currentPrice-historicalMedian)/historicalMedian*100:null;
 const usableEvidence=input.evidence.filter(row=>row.product_key===productKey&&row.status==="verified"&&(!row.expires_at||time(row.expires_at)>now)&&time(row.observed_at)<=now&&now-time(row.observed_at)<=policy.maxEvidenceAgeMs&&row.confidence>=0.5);
 const directionalEvidence=usableEvidence.filter(row=>direction(row)!==null);
 const groups=new Set(directionalEvidence.map(row=>row.independence_group).filter(Boolean));
 const domains=[...new Set(directionalEvidence.map(row=>row.domain))];
 const reasons:OpportunityReason[]=[];
 let weighted=0,totalWeight=0,confidenceSum=0,horizonValues:number[]=[];
 for(const domain of ["supply","demand","landed_cost","cross_commodity","event"] as const){
  const rows=usableEvidence.filter(row=>row.domain===domain);
  const perGroup=new Map<string,EvidenceRow>();for(const row of rows){const key=row.independence_group||row.source_id;const previous=perGroup.get(key);if(!previous||row.confidence>previous.confidence)perGroup.set(key,row);}
  const independent=[...perGroup.values()],directions=independent.map(row=>({row,dir:direction(row)})).filter(x=>x.dir!==null);
  if(!directions.length)continue;
  const weight=DOMAIN_WEIGHT[domain],domainScore=directions.reduce((sum,item)=>sum+(item.dir==="bullish"?1:item.dir==="bearish"?-1:0)*item.row.confidence,0)/directions.length;
  weighted+=domainScore*weight;totalWeight+=weight;confidenceSum+=directions.reduce((sum,item)=>sum+item.row.confidence,0)/directions.length;
  for(const item of directions){const h=Number(item.row.payload?.horizon_days??item.row.payload?.horizonDays);if(Number.isFinite(h)&&h>0&&h<=365)horizonValues.push(h);}
  reasons.push({domain:LABEL[domain],direction:Math.abs(domainScore)<0.15?"mixed":domainScore>0?"bullish":"bearish",score:Math.round(domainScore*100),sourceCount:rows.length,independentGroups:independent.length,summary:directions.slice(0,2).map(x=>summarize(x.row)).join("؛ ")});
 }
 const driverScore=totalWeight?weighted/totalWeight:0;
 const valuationScore=discountPremiumPct===null?0:Math.max(-1,Math.min(1,-discountPremiumPct/12));
 const combinedScore=driverScore*0.72+valuationScore*0.28;
 const buyScore=Math.round(50+50*combinedScore),sellScore=Math.round(50-50*combinedScore);
 const evidenceCoverage=domains.length/5,independenceCoverage=Math.min(1,groups.size/5),avgConfidence=usableEvidence.length?usableEvidence.reduce((sum,row)=>sum+row.confidence,0)/usableEvidence.length:0;
 const confidence=Math.round(100*(0.35*evidenceCoverage+0.3*independenceCoverage+0.35*avgConfidence));
 if(!comparable.length)blocked.push("قیمت جاری معتبر و نرمال‌شده ریال/کیلوگرم موجود نیست.");
 if(comparable.length<policy.minComparableSources)blocked.push("تعداد منابع قیمت قابل‌مقایسه کافی نیست.");
 if(!Number.isFinite(lastPriceAt)||now-lastPriceAt>policy.maxPriceAgeMs)blocked.push("قیمت جاری قدیمی یا فاقد زمان معتبر است.");
 if(series.length<policy.minComparableSources)blocked.push("تاریخچه کافی از حداقل دو منبع مستقل وجود ندارد.");
 if(historyCount<policy.minHistoryPerSource*policy.minComparableSources)blocked.push("تعداد مشاهدات تاریخی برای ارزیابی کفایت ندارد.");
 if(groups.size<policy.minIndependentGroups)blocked.push("شواهد از تعداد منابع مستقل کافی برخوردار نیست.");
 if(domains.length<policy.minDomains)blocked.push("پوشش حوزه‌های بنیادی برای صدور سیگنال کافی نیست.");
 if(!Number.isFinite(historicalMedian)||!Number.isFinite(currentPrice))blocked.push("مبنای مقایسه قیمت تاریخی و جاری محاسبه‌پذیر نیست.");
 const domainConflict=domains.length>=2&&Math.abs(driverScore)<0.12;
 if(domainConflict)blocked.push("شواهد بنیادی جهت متناقض یا خنثی دارند.");
 if(confidence<policy.minConfidence)blocked.push("امتیاز اطمینان شواهد پایین‌تر از حد سیاست است.");
 let action:TradeAction="NO_SIGNAL";
 if(!blocked.length&&buyScore>=policy.minScore&&buyScore-sellScore>=policy.minScoreMargin)action="BUY";
 else if(!blocked.length&&sellScore>=policy.minScore&&sellScore-buyScore>=policy.minScoreMargin)action="SELL";
 else if(!blocked.length)blocked.push("مزیت خرید یا فروش به آستانه تصمیم‌گیری نرسیده است.");
 const risk=blocked.length?"UNASSESSED":(Number(volatilityPct)>8||confidence<75||usableEvidence.some(row=>row.domain==="event")?"HIGH":Number(volatilityPct)>4||confidence<85?"MEDIUM":"LOW");
 return{productKey,productName:name,action,buyScore,sellScore,confidence,risk,currentPrice:Number.isFinite(currentPrice)?currentPrice:null,historicalMedian:Number.isFinite(historicalMedian)?historicalMedian:null,discountPremiumPct,volatilityPct,sourceCount:sourceIds.length,observationCount:historyCount,independentSources:groups.size,domainCoverage:domains,reasons,asOf:now,validUntil:Math.min(lastPriceAt+policy.maxPriceAgeMs,...usableEvidence.map(row=>row.expires_at?time(row.expires_at):time(row.observed_at)+policy.maxEvidenceAgeMs)),horizonDays:horizonValues.length?Math.round(median(horizonValues)):null,blockedReasons:blocked,policyVersion:"trade-opportunity-v1.0.0"};
 }).sort((a,b)=>{const aScore=Math.max(a.buyScore,a.sellScore),bScore=Math.max(b.buyScore,b.sellScore);return Number(b.action!=="NO_SIGNAL")-Number(a.action!=="NO_SIGNAL")||bScore-aScore||b.confidence-a.confidence;});}
