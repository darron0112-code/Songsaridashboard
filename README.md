# SONGSARI BOY | Global Investment Terminal V0.1

모바일 다크모드 투자 리서치 대시보드. 시장, 섹터, 거시·신용, 기업, 투자전략, 일정, 리서치 7개 메뉴를 제공합니다.

## 배포
- GitHub Pages: Settings → Pages → Build and deployment → Deploy from a branch → main / (root) → Save.
- 또는 Vercel에서 이 저장소 Import → Framework Preset Other → Deploy.
- 현재 공개 저장소입니다. 개인 보유내역, 비밀번호, API 키, 유료·재배포 제한 데이터를 커밋하지 마세요.
- 자동 데이터 수집은 Actions → Update published macro data → Run workflow에서 최초 실행합니다. 실행 권한 및 네트워크 상태에 따라 실패할 수 있습니다. 스케줄은 22:35 UTC(07:35 KST), 지연 가능. 웹사이트의 데이터 갱신이며 기존 ChatGPT 브리핑 예약과 별개입니다.
- 화면을 열면 data/market.json을 읽습니다. 비어 있으면 미연결로 표시합니다. JSON 불러오기는 브라우저에서만 처리됩니다.

## 현재 범위
- FRED에서 정부·연준 공개 거시자료 수집용 Python 스크립트. 모든 시리즈의 재배포 조건 및 가용성을 배포 전 확인해야 합니다.
- 주식·ETF 시세, 시장 컨센서스, 회사채/기업 CDS, 경제 일정, 펀드 플로우 및 AI 자동 분석은 공급처 미연결. 임의 숫자를 표시하지 않습니다.
- 섹터 ETF 수정종가 시계열을 불러오면 1/5/21/252 거래일 및 YTD 비교가 가능합니다. Finviz 집계와 ETF 수익률은 다릅니다.
- 가치평가·위험예산 계산기는 사용자 가정으로 동작합니다. 자동 주문 없음.

## JSON 형식
```json
{"generatedAt":"수집 전","series":{},"consensus":{},"earnings":[],"events":[],"errors":[]}
```
series 키별 {unit,source,history:[{date:"YYYY-MM-DD",value:number}]}.
consensus 티커별 {eps,margin,period,asOf,source}. margin은 영업이익률 %. EPS 기간 및 GAAP/조정 기준을 명시.
earnings [{ticker,metric,prior,guidance,estimate,asOf,source}].
events [{time,name,prior,estimate,actual,focus,source}] (KST).
모든 데이터는 실제 기준일과 출처를 포함하고, 동일 기준의 시계열을 사용합니다. 기업 가격은 실제 종가와 수정종가를 혼용하지 마세요.

투자 자문이 아닌 연구 도구입니다.
