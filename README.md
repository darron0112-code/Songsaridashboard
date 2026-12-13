# SONGSARI BOY | Global Investment Terminal V0.6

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

## V0.6 운영 점검
- 시세·거시 API는 Vercel Production 전용입니다. 프로젝트 배포 보호에서 **All Deployments**를 유지하고 비로그인 상태에서 홈페이지와 두 API가 모두 가려지는지 확인하세요. 로그인이 완료된 브라우저에서 실제 응답을 별도로 검증하세요.
- FMP는 응답을 화면에 표시할 권한을 별도로 확인하기 전에는 비활성화됩니다. 계약상 보호된 대시보드 내 표시가 허용되고 접근 범위를 확인한 경우에만 Vercel 환경 변수 `FMP_DISPLAY_ALLOWED=true`를 설정하세요. 기존 API 키는 서버에만 둡니다. Twelve Data는 연결 진단용이며 시세를 표시하지 않습니다.
- 미연결 시 예시 데이터로 대체하지 않습니다. 수동 JSON을 열면 그 파일 데이터만 표시하고, 새로고침하면 자동 데이터로 돌아옵니다. 카드 날짜는 관측일 또는 종가 기준일, 탭의 KST 시각은 조회 시각입니다.
- FRED 자동 조회는 활성 화면에서 15분마다 갱신 여부를 확인합니다. 함수 인스턴스·브라우저에서 정상 수신은 최대 6시간 재사용하며, 부분 실패는 15분 후 재시도합니다. 런타임 조회 실패 시 배포/이전 관측치를 유지합니다. 기존 GitHub Actions 수집과는 별개이며, 서버를 실행해 두는 백그라운드 스케줄은 아닙니다.
- FMP 종가는 미국 및 각 지수의 현지 17시 전까진 당일 봉을 제외하며, BTC는 UTC 당일 봉을 제외합니다. 배당 포함 총수익률 또는 실시간 체결가가 아닙니다. 캐시와 호출 중복 방지는 함수 인스턴스별이며, 전체 배포의 공급처 호출 한도를 보장하지 않습니다.
- 로컬 검증: `node --test tests/data.test.mjs`, `node scripts/check-fred.cjs`. 테스트의 가상 응답은 로컬 테스트에만 사용하며 운영 데이터에는 포함하지 않습니다. Playwright와 Chromium을 사용할 수 있으면 `node tests/browser-smoke.mjs`로 390·768px 화면을 검증합니다.
