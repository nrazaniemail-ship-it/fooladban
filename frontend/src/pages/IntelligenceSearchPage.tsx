import {useMemo,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Alert,Button,Card,Input,Space,Spin,Statistic,Tag,Typography} from "antd";
import {apiGet,type MarketEventRow,type MarketRow,type SourceRow} from "../data/market-api";
import {buildMarketSearchIndex} from "../domain/market-search-index";
import {expandQuery,searchDocuments} from "../domain/intelligent-search";
const {Title,Text}=Typography;
const capabilityItems=[["جست‌وجوی تخصصی فارسی","نرمال‌سازی حروف و اعداد فارسی/عربی، مترادف‌های تخصصی و بازیابی چندمنبعی."],["رتبه‌بندی شفاف","تطبیق عبارت، تازگی مشاهده و منبع داده در کنار نمایش منشأ هر نتیجه."],["تحلیل تغییرات بازار","اتصال به آخرین قیمت‌های ثبت‌شده و رویدادهای تغییر قیمت از API فولادبان."],["کنترل کیفیت شواهد","تفکیک داده ثبت‌شده از شواهد بررسی‌شده؛ جلوگیری از ساختن قیمت و خبر."],["موتور عرضه و تقاضا","آماده اتصال داده‌های عرضه بورس، تولید، موجودی و شاخص‌های تقاضا."],["پیش‌بینی و فرصت‌یابی","مرحله بعد: سناریو، آزمون گذشته‌نگر، ریسک و شرایط ابطال سیگنال."]] as const;
const kindLabel:Record<string,string>={price:"قیمت ثبت‌شده",source:"منبع داده",event:"رویداد بازار"};
function dateLabel(value?:string){if(!value)return "زمان ثبت نشده";const date=new Date(value);return Number.isNaN(date.getTime())?"زمان نامعتبر":new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short"}).format(date);}
export function IntelligenceSearchPage(){
 const[query,setQuery]=useState("");
 const marketQuery=useQuery({queryKey:["public","market"],queryFn:({signal})=>apiGet<MarketRow[]>("/public/market",signal),staleTime:30_000,refetchInterval:60_000,retry:1});
 const sourcesQuery=useQuery({queryKey:["public","sources"],queryFn:({signal})=>apiGet<SourceRow[]>("/public/sources",signal),staleTime:60_000,refetchInterval:120_000,retry:1});
 const eventsQuery=useQuery({queryKey:["public","events"],queryFn:({signal})=>apiGet<MarketEventRow[]>("/public/events",signal),staleTime:30_000,refetchInterval:60_000,retry:1});
 const market=marketQuery.data??[],sources=sourcesQuery.data??[],events=eventsQuery.data??[];
 const documents=useMemo(()=>buildMarketSearchIndex(market,sources,events),[market,sources,events]);
 const expanded=useMemo(()=>expandQuery(query),[query]);
 const hits=useMemo(()=>searchDocuments(query,documents,{limit:50}),[query,documents]);
 const loading=marketQuery.isLoading||sourcesQuery.isLoading||eventsQuery.isLoading;
 const failures=[marketQuery,sourcesQuery,eventsQuery].filter(q=>q.isError).length;
 const connected=[marketQuery,sourcesQuery,eventsQuery].filter(q=>q.isSuccess).length;
 const refresh=()=>Promise.all([marketQuery.refetch(),sourcesQuery.refetch(),eventsQuery.refetch()]);
 return <div className="fb-app"><header className="fb-topbar"><div className="fb-brand">فولادبان</div><Space wrap><Tag color={connected===3?"success":connected>0?"processing":"default"}>{connected===3?"اتصال API برقرار":connected>0?"اتصال ناقص":"در انتظار اتصال"}</Tag><Button onClick={()=>void refresh()} loading={loading}>به‌روزرسانی داده‌ها</Button></Space></header>
 <main className="fb-shell"><section className="fb-hero"><div><Title level={2}>مرکز جست‌وجو و تحلیل هوشمند بازار فولاد</Title><Typography.Paragraph className="fb-muted">جست‌وجو روی داده‌های واقعی ثبت‌شده در فولادبان؛ همراه با زمان مشاهده، محصول و منبع هر رکورد.</Typography.Paragraph></div><span className="fb-status">موتور جست‌وجو · نسخه متصل به API</span></section>
 <section className="fb-capabilities" style={{marginTop:0,marginBottom:18}}><article className="fb-capability"><Statistic title="آخرین قیمت‌های بازار" value={market.length}/></article><article className="fb-capability"><Statistic title="منابع ثبت‌شده" value={sources.length}/></article><article className="fb-capability"><Statistic title="رویدادهای تغییر قیمت" value={events.length}/></article></section>
 <Card className="fb-search-panel" bordered={false}><Space align="center" style={{width:"100%",justifyContent:"space-between"}} wrap><Title level={4} style={{margin:0}}>جست‌وجوی یکپارچه</Title><Text type="secondary">به‌روزرسانی خودکار هر ۶۰ تا ۱۲۰ ثانیه</Text></Space>
 <Input.Search style={{marginTop:16}} size="large" value={query} onChange={event=>setQuery(event.target.value)} onSearch={setQuery} placeholder="مثلاً: قیمت میلگرد، تغییرات ورق گرم، منابع شمش..." enterButton={<Button type="primary">جست‌وجو</Button>} allowClear/>
 {expanded.length>0&&<Typography.Paragraph className="fb-muted" style={{marginTop:12}}>عبارت‌های توسعه‌یافته: {expanded.join(" · ")}</Typography.Paragraph>}
 {failures>0&&<Alert style={{marginTop:16}} type="warning" showIcon message="بخشی از داده‌ها دریافت نشد" description="نتایج فقط از endpointهایی ساخته می‌شوند که با موفقیت پاسخ داده‌اند. وضعیت اتصال را بررسی یا دوباره‌سازی کنید."/>}
 {loading&&<div style={{padding:24,textAlign:"center"}}><Spin tip="دریافت داده‌های بازار..."/></div>}
 {!loading&&query.trim()&&hits.length>0&&<div style={{marginTop:16}}><Text type="secondary">{hits.length} نتیجه از {documents.length} رکورد موجود</Text>{hits.map(hit=><Card key={hit.document.id} size="small" style={{marginTop:10,borderColor:"#DCE4EB"}}><Space wrap><Text strong>{hit.document.title}</Text><Tag color={hit.document.kind==="price"?"blue":hit.document.kind==="event"?"gold":"default"}>{kindLabel[hit.document.kind]??hit.document.kind}</Tag><Tag>امتیاز تطبیق {hit.score.toFixed(1)}</Tag></Space><Typography.Paragraph style={{marginTop:8,marginBottom:8}}>{hit.document.summary}</Typography.Paragraph><Space wrap><Text type="secondary">منبع: {hit.document.sourceName??"ثبت نشده"}</Text><Text type="secondary">زمان: {dateLabel(hit.document.observedAt)}</Text><Text type="secondary">عبارت‌های منطبق: {hit.matchedTerms.join("، ")}</Text></Space></Card>)}</div>}
 {!loading&&query.trim()&&hits.length===0&&<Alert style={{marginTop:16}} type="info" showIcon message="نتیجه‌ای در داده‌های فعلی پیدا نشد" description={documents.length?"عبارت یا نام محصول را تغییر دهید؛ این جست‌وجو فعلاً روی قیمت‌ها، منابع و رویدادهای ثبت‌شده API انجام می‌شود.":"هنوز داده عمومی در API در دسترس نیست؛ اتصال Worker و پیکربندی CORS را بررسی کنید."}/>}
 {!query.trim()&&!loading&&<Typography.Paragraph className="fb-muted" style={{marginTop:16}}>برای شروع جست‌وجو، نام محصول، گرید، کارخانه یا موضوع بازار را وارد کنید. داده‌ها از API عمومی فولادبان دریافت می‌شوند و هیچ قیمت نمونه‌ای به نتایج اضافه نمی‌شود.</Typography.Paragraph>}
 </Card>
 <section className="fb-capabilities">{capabilityItems.map(([title,description])=><article className="fb-capability" key={title}><strong>{title}</strong><Text>{description}</Text></article>)}</section>
 <Alert style={{marginTop:18}} type="info" showIcon message="دامنه عملکرد این نسخه" description="اتصال زنده به endpointهای عمومی قیمت بازار، منابع و رویدادها انجام شده است. این نسخه هنوز خزنده عمومی وب، جست‌وجوی معنایی embedding، اخبار زنده، عرضه و تقاضای کامل یا پیش‌بینی قیمت را اجرا نمی‌کند. داده ثبت‌شده نیز به‌تنهایی به معنی تأیید مستقل نیست."/>
 </main></div>;
}
