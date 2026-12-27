export type DecisionStatus="READY"|"WATCH"|"NO_SIGNAL"|"STALE"|"CONFLICTED"|"INSUFFICIENT_EVIDENCE";
export type DecisionProfile="trader"|"procurement"|"industrial_sales";
export type EvidenceQualityInput={coverage:number;independentSources:number;priceObservedAt?:string;conflictDetected:boolean;verifiedEvidenceCount:number;modelBacktestPassed:boolean;confidence:number};
export type DecisionGateResult={status:DecisionStatus;allowed:boolean;reasons:string[]};
export function evaluateDecisionGate(input:EvidenceQualityInput,now=Date.now()):DecisionGateResult{
 const reasons:string[]=[];
 if(input.conflictDetected)return{status:"CONFLICTED",allowed:false,reasons:["شواهد معتبر با یکدیگر تعارض دارند."]};
 if(input.priceObservedAt){const age=now-Date.parse(input.priceObservedAt);if(!Number.isFinite(age)||age<0||age>48*60*60*1000)return{status:"STALE",allowed:false,reasons:["قیمت مبنا قدیمی یا دارای زمان نامعتبر است."]};}
 else reasons.push("زمان مشاهده قیمت مبنا موجود نیست.");
 if(!Number.isFinite(input.coverage)||input.coverage<.7)reasons.push("پوشش داده کمتر از ۷۰٪ است.");
 if(input.independentSources<2)reasons.push("حداقل دو شاهد مستقل در دسترس نیست.");
 if(input.verifiedEvidenceCount<1)reasons.push("هیچ شاهد تأییدشده‌ای وجود ندارد.");
 if(!input.modelBacktestPassed)reasons.push("مدل در آزمون خارج از نمونه تأیید نشده است.");
 if(!Number.isFinite(input.confidence)||input.confidence<.55)reasons.push("اطمینان مدل کمتر از آستانه مجاز است.");
 return reasons.length?{status:"NO_SIGNAL",allowed:false,reasons}:{status:"READY",allowed:true,reasons:[]};
}
