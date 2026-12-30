import {useMemo} from "react";
import {useQueries,useQueryClient} from "@tanstack/react-query";
import {Alert,Button,Card,Col,Row,Space,Statistic,Tag,Typography} from "antd";
import type {EvidenceRow,MarketRow,ObservationRow} from "../data/market-api";
import {apiGet} from "../data/market-api";
import {evaluateTradingOpportunities} from "../domain/trading-opportunity-engine";
const {Text,Title}=Typography;
type Props={market:MarketRow[];evidence:EvidenceRow[];loading?:boolean;onRefresh?:()=>void};
const fmt=(value:number|null|undefined)=>value==null?"—":new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2}).format(value);
const actionLabel={BUY:"جذاب برای خرید",SELL:"جذاب برای فروش",NO_SIGNAL:"فعلاً بدون سیگنال"} as const;
export function OpportunityBoard({market,evidence,loading=false,onRefresh}:Props){
 const queryClient=useQueryClient();
 const productKeys=useMemo(()=>[...new Set(market.map(row=>row.product_key).filter(Boolean))],[market]);
 const histories=useQueries({queries:productKeys.map(key=>({queryKey:["public","opportunity-observations",key],queryFn:({signal}: {signal:AbortSignal})=>apiGet<ObservationRow[]>("/public/observations?product_key="+encodeURIComponent(key),signal),staleTime:30_000,refetchInterval:60_000,refetchOnWindowFocus:true,retry:1}))});
 const observations=useMemo(()=>histories.flatMap(query=>query.data??[]),[histories]);
 const opportunities=useMemo(()=>evaluateTradingOpportunities({market,observations,evidence}),[market,observations,evidence]);
 const pending=histories.some(query=>query.isLoading);
 const refreshAll=()=>{void queryClient.invalidateQueries({queryKey:["public","opportunity-observations"]});onRefresh?.();};
 const ready=opportunities.filter(item=>item.action!=="NO_SIGNAL");
 const unavailable=opportunities.filter(item=>item.action==="NO_SIGNAL");
 return <section className="fb-opportunity-board" style={{marginTop:22}}>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:14}}><div><Title level={3} style={{margin:0}}>موتور کشف فرصت معامله</Title><Text type="secondary">ارزیابی چندعاملی خرید و فروش بر پایه قیمت، تاریخچه و شواهد بنیادی تأییدشده</Text></div><Space wrap><Tag color={ready.length?"success":"default"}>{ready.length} فرصت معتبر</Tag><Button onClick={refreshAll} loading={loading||pending}>تحلیل مجدد</Button></Space></div>
 <Row gutter={[12,12]} style={{marginBottom:14}}><Col xs={12} md={6}><Card size="small"><Statistic title="محصولات بررسی‌شده" value={opportunities.length}/></Card></Col><Col xs={12} md={6}><Card size="small"><Statistic title="فرصت خرید/فروش" value={ready.length}/></Card></Col><Col xs={12} md={6}><Card size="small"><Statistic title="نیازمند شواهد بیشتر" value={unavailable.length}/></Card></Col><Col xs={12} md={6}><Card size="small"><Statistic title="شواهد تأییدشده" value={evidence.length}/></Card></Col></Row>
 {pending&&<Alert type="info" showIcon message="در حال دریافت تاریخچه قیمت محصولات برای ارزیابی فرصت‌ها..."/>}
 {!pending&&ready.length===0&&<Alert type="warning" showIcon message="در حال حاضر فرصت معاملاتی قابل اتکا شناسایی نشد." description="این به معنی نبود فرصت در بازار نیست؛ یعنی داده‌های فعلی هنوز از آستانه کیفیت، تنوع منابع مستقل و پوشش بنیادی سیاست موتور عبور نکرده‌اند. با تکمیل داده‌های تولید، تقاضا، هزینه تمام‌شده، کامودیتی‌ها و رخدادها امکان صدور سیگنال فراهم می‌شود."/>}
 {ready.map(item=><Card key={item.productKey} style={{marginTop:12,borderColor:item.action==="BUY"?"var(--fb-buy,#B7D9F3)":"var(--fb-sell,#E6C7C7)"}}><div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><Title level={4} style={{margin:"0 0 6px"}}>{item.productName}</Title><Text type="secondary">{item.productKey}</Text></div><Space wrap><Tag color={item.action==="BUY"?"success":"error"}>{actionLabel[item.action]}</Tag><Tag color={item.risk==="LOW"?"success":item.risk==="MEDIUM"?"warning":"error"}>ریسک {item.risk==="LOW"?"پایین":item.risk==="MEDIUM"?"متوسط":"بالا"}</Tag></Space></div>
 <Row gutter={[12,12]} style={{marginTop:14}}><Col xs={12} md={6}><Statistic title="امتیاز خرید" value={item.buyScore} suffix="/ 100"/></Col><Col xs={12} md={6}><Statistic title="امتیاز فروش" value={item.sellScore} suffix="/ 100"/></Col><Col xs={12} md={6}><Statistic title="اطمینان شواهد" value={item.confidence} suffix="%"/></Col><Col xs={12} md={6}><Statistic title="قیمت جاری مرجع" value={fmt(item.currentPrice)}/></Col></Row>
 <Row gutter={[12,12]} style={{marginTop:4}}><Col xs={12} md={6}><Text type="secondary">میانه تاریخچه: </Text><Text strong>{fmt(item.historicalMedian)}</Text></Col><Col xs={12} md={6}><Text type="secondary">فاصله از تاریخچه: </Text><Text strong>{item.discountPremiumPct===null?"—":fmt(item.discountPremiumPct)+"٪"}</Text></Col><Col xs={12} md={6}><Text type="secondary">منابع قیمت: </Text><Text strong>{fmt(item.sourceCount)}</Text></Col><Col xs={12} md={6}><Text type="secondary">منابع مستقل بنیادی: </Text><Text strong>{fmt(item.independentSources)}</Text></Col></Row>
 <div style={{marginTop:12}}><Text strong>حوزه‌های تأییدشده: </Text>{item.domainCoverage.map(domain=><Tag key={domain} color="blue">{({supply:"عرضه",demand:"تقاضا",landed_cost:"هزینه تمام‌شده",cross_commodity:"کامودیتی",event:"رخداد"})[domain]||domain}</Tag>)}</div>
 <div style={{marginTop:12}}><Text strong>دلایل تصمیم</Text>{item.reasons.map(reason=><div key={reason.domain} style={{marginTop:8,padding:10,borderRadius:8,background:"var(--fb-soft,#F4F7FA)"}}><Space wrap><Text strong>{reason.domain}</Text><Tag color={reason.direction==="bullish"?"success":reason.direction==="bearish"?"error":"default"}>{reason.direction==="bullish"?"اثر افزایشی قیمت":reason.direction==="bearish"?"اثر کاهشی قیمت":"اثر خنثی/ترکیبی"}</Tag><Text type="secondary">امتیاز {reason.score}</Text></Space><div><Text>{reason.summary}</Text></div></div>)}</div>
 <Alert style={{marginTop:12}} type="info" showIcon message="تصمیم پیشنهادی، نه دستور معامله" description="پیش از اقدام، قیمت لحظه اجرا، هزینه حمل و مالیات، نقدشوندگی، اندازه موقعیت و شرایط ابطال را بررسی کنید. این نسخه قیمت هدف قطعی یا اجرای خودکار سفارش ارائه نمی‌کند."/>
 </Card>)}
 {unavailable.length>0&&<Card size="small" style={{marginTop:12}}><Title level={5}>محصولات فاقد سیگنال معتبر</Title>{unavailable.slice(0,12).map(item=><div key={item.productKey} style={{padding:"9px 0",borderBottom:"1px solid #E8EDF2"}}><Space wrap><Text strong>{item.productName}</Text><Tag>عدم صدور سیگنال</Tag></Space><div><Text type="secondary">{item.blockedReasons.slice(0,3).join(" · ")||"در انتظار تکمیل داده"}</Text></div></div>)}</Card>}
 <Text type="secondary" style={{display:"block",marginTop:12}}>سیاست موتور: {opportunities[0]?.policyVersion||"trade-opportunity-v1.0.0"} · سیگنال‌ها فقط با قیمت‌های تازه، تاریخچه چندمنبعی و شواهد بنیادی تأییدشده صادر می‌شوند.</Text>
 </section>;
}
