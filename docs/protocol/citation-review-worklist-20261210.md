# Human Citation & Claim Review Worklist (G1.11 / G4.7) · 2026-12-10

Generated deterministically by `pnpm exec tsx scripts/generate-citation-worklist.mts`.
No quote, access date, or verdict is invented here. A human reviewer inspects each
source below, records a real `access_date` and verbatim quotation (<= 25 words) in
`data/citations.json`, and resolves each non-template backlog verdict in
`docs/claim-surface-backlog.json`.

## Summary

- Template citations currently registered: **71 / 227**
- Distinct missing template sources to verify: **150** (covering **156** template references)
- Non-template backlog sentences with null verdict: **57**

## 1. Missing template citations (prioritized by reuse across templates)

| # | Identifier | Lookup URL | Year | Templates citing | Title |
| --- | --- | --- | --- | ---: | --- |
| 1 | `pmid:24813892` | [Open](https://pubmed.ncbi.nlm.nih.gov/24813892/) | — | 2 (`cognitive-aging-klotho-rs9536314, longevity-klotho-kl-vs-rs9536314`) | — |
| 2 | `pmid:30899065` | [Open](https://pubmed.ncbi.nlm.nih.gov/30899065/) | — | 2 (`photic-sneeze-reflex-2q22, photic-sneeze-reflex-zeb2`) | — |
| 3 | `pmid:32189324` | [Open](https://pubmed.ncbi.nlm.nih.gov/32189324/) | — | 2 (`cyp2c9-rs1057910-one-position, cyp2c9-rs1799853-one-position`) | — |
| 4 | `pmid:35034351` | [Open](https://pubmed.ncbi.nlm.nih.gov/35034351/) | — | 2 (`cyp2c19-rs12248560-one-position, cyp2c19-rs4244285-one-position`) | — |
| 5 | `pmid:7581459` | [Open](https://pubmed.ncbi.nlm.nih.gov/7581459/) | — | 2 (`red-hair-fair-skin-mc1r-rs1805007, sun-sensitivity-mc1r-variants`) | — |
| 6 | `pmid:8696333` | [Open](https://pubmed.ncbi.nlm.nih.gov/8696333/) | — | 2 (`hemochromatosis-hfe-c282y-rs1800562, hemochromatosis-hfe-h63d-rs1799945`) | — |
| 7 | `pmid:10192379` | [Open](https://pubmed.ncbi.nlm.nih.gov/10192379/) | — | 1 (`sprint-power-actn3`) | — |
| 8 | `pmid:10233211` | [Open](https://pubmed.ncbi.nlm.nih.gov/10233211/) | — | 1 (`caffeine-metabolism-cyp1a2-rs762551`) | — |
| 9 | `pmid:10973253` | [Open](https://pubmed.ncbi.nlm.nih.gov/10973253/) | — | 1 (`type-2-diabetes-pparg-pro12ala`) | — |
| 10 | `pmid:10999835` | [Open](https://pubmed.ncbi.nlm.nih.gov/10999835/) | — | 1 (`ovarian-fsh-response-fshr-asn680ser`) | — |
| 11 | `pmid:11385576` | [Open](https://pubmed.ncbi.nlm.nih.gov/11385576/) | — | 1 (`crohns-disease-nod2`) | — |
| 12 | `pmid:11385577` | [Open](https://pubmed.ncbi.nlm.nih.gov/11385577/) | — | 1 (`crohns-disease-nod2`) | — |
| 13 | `pmid:11788828` | [Open](https://pubmed.ncbi.nlm.nih.gov/11788828/) | — | 1 (`lactase-persistence-lct-rs4988235`) | — |
| 14 | `pmid:11792841` | [Open](https://pubmed.ncbi.nlm.nih.gov/11792841/) | — | 1 (`longevity-klotho-kl-vs-rs9536314`) | — |
| 15 | `pmid:12540637` | [Open](https://pubmed.ncbi.nlm.nih.gov/12540637/) | — | 1 (`type-2-diabetes-kcnj11-e23k`) | — |
| 16 | `pmid:12648968` | [Open](https://pubmed.ncbi.nlm.nih.gov/12648968/) | — | 1 (`pregnancy-thrombosis-factor-v-leiden`) | — |
| 17 | `pmid:12692541` | [Open](https://pubmed.ncbi.nlm.nih.gov/12692541/) | — | 1 (`norovirus-secretor-fut2-rs601338`) | — |
| 18 | `pmid:12724780` | [Open](https://pubmed.ncbi.nlm.nih.gov/12724780/) | — | 1 (`autoimmune-thyroid-ctla4`) | — |
| 19 | `pmid:12843179` | [Open](https://pubmed.ncbi.nlm.nih.gov/12843179/) | — | 1 (`longevity-igf1r-rs2229765`) | — |
| 20 | `pmid:1394429` | [Open](https://pubmed.ncbi.nlm.nih.gov/1394429/) | — | 1 (`blood-pressure-agt-m235t`) | — |
| 21 | `pmid:14559957` | [Open](https://pubmed.ncbi.nlm.nih.gov/14559957/) | — | 1 (`longevity-cetp-i405v-rs5882`) | — |
| 22 | `pmid:15130757` | [Open](https://pubmed.ncbi.nlm.nih.gov/15130757/) | — | 1 (`longevity-il6-rs1800795`) | — |
| 23 | `pmid:15208781` | [Open](https://pubmed.ncbi.nlm.nih.gov/15208781/) | — | 1 (`rheumatoid-arthritis-ptpn22`) | — |
| 24 | `pmid:15565110` | [Open](https://pubmed.ncbi.nlm.nih.gov/15565110/) | — | 1 (`stress-response-fkbp5-rs1360780`) | — |
| 25 | `pmid:15723792` | [Open](https://pubmed.ncbi.nlm.nih.gov/15723792/) | — | 1 (`bitter-taste-tas2r38`) | — |
| 26 | `pmid:15732191` | [Open](https://pubmed.ncbi.nlm.nih.gov/15732191/) | — | 1 (`longevity-tp53-pro72-rs1042522`) | — |
| 27 | `pmid:15733200` | [Open](https://pubmed.ncbi.nlm.nih.gov/15733200/) | — | 1 (`attention-chrna4-rs1044396`) | — |
| 28 | `pmid:15902657` | [Open](https://pubmed.ncbi.nlm.nih.gov/15902657/) | — | 1 (`male-pattern-baldness-ar-rs6152`) | — |
| 29 | `pmid:16044172` | [Open](https://pubmed.ncbi.nlm.nih.gov/16044172/) | — | 1 (`emotional-reactivity-tph2-rs4570625`) | — |
| 30 | `pmid:16642438` | [Open](https://pubmed.ncbi.nlm.nih.gov/16642438/) | — | 1 (`psoriasis-hla-c-0602`) | — |
| 31 | `pmid:17053149` | [Open](https://pubmed.ncbi.nlm.nih.gov/17053149/) | — | 1 (`episodic-memory-kibra-rs17070145`) | — |
| 32 | `pmid:17068223` | [Open](https://pubmed.ncbi.nlm.nih.gov/17068223/) | — | 1 (`inflammatory-bowel-disease-il23r`) | — |
| 33 | `pmid:17135278` | [Open](https://pubmed.ncbi.nlm.nih.gov/17135278/) | — | 1 (`nicotine-dependence-chrna5-rs16969968`) | — |
| 34 | `pmid:17339269` | [Open](https://pubmed.ncbi.nlm.nih.gov/17339269/) | — | 1 (`recurrent-pregnancy-loss-anxa5-m2`) | — |
| 35 | `pmid:17401363` | [Open](https://pubmed.ncbi.nlm.nih.gov/17401363/) | — | 1 (`prostate-colorectal-8q24-rs6983267`) | — |
| 36 | `pmid:17434869` | [Open](https://pubmed.ncbi.nlm.nih.gov/17434869/) | — | 1 (`obesity-fto-rs9939609`) | — |
| 37 | `pmid:17453061` | [Open](https://pubmed.ncbi.nlm.nih.gov/17453061/) | — | 1 (`reward-sensitivity-ankk1-rs1800497`) | — |
| 38 | `pmid:17478681` | [Open](https://pubmed.ncbi.nlm.nih.gov/17478681/) | — | 1 (`coronary-artery-disease-9p21`) | — |
| 39 | `pmid:17529974` | [Open](https://pubmed.ncbi.nlm.nih.gov/17529974/) | — | 1 (`breast-cancer-2q35-rs13387042`) | — |
| 40 | `pmid:17535973` | [Open](https://pubmed.ncbi.nlm.nih.gov/17535973/) | — | 1 (`longevity-tp53-pro72-rs1042522`) | — |
| 41 | `pmid:17574217` | [Open](https://pubmed.ncbi.nlm.nih.gov/17574217/) | — | 1 (`novelty-seeking-drd4-rs1800955`) | — |
| 42 | `pmid:17603472` | [Open](https://pubmed.ncbi.nlm.nih.gov/17603472/) | — | 1 (`atrial-fibrillation-pitx2-rs2200733`) | — |
| 43 | `pmid:17618284` | [Open](https://pubmed.ncbi.nlm.nih.gov/17618284/) | — | 1 (`prostate-colorectal-8q24-rs6983267`) | — |
| 44 | `pmid:17660530` | [Open](https://pubmed.ncbi.nlm.nih.gov/17660530/) | — | 1 (`multiple-sclerosis-hla-drb1-1501`) | — |
| 45 | `pmid:17718394` | [Open](https://pubmed.ncbi.nlm.nih.gov/17718394/) | — | 1 (`alcohol-metabolism-adh1b-rs1229984`) | — |
| 46 | `pmid:17804842` | [Open](https://pubmed.ncbi.nlm.nih.gov/17804842/) | — | 1 (`lupus-stat4`) | — |
| 47 | `pmid:17873857` | [Open](https://pubmed.ncbi.nlm.nih.gov/17873857/) | — | 1 (`androstenone-smell-or7d4`) | — |
| 48 | `pmid:17934461` | [Open](https://pubmed.ncbi.nlm.nih.gov/17934461/) | — | 1 (`colorectal-smad7-rs4939827`) | — |
| 49 | `pmid:17999355` | [Open](https://pubmed.ncbi.nlm.nih.gov/17999355/) | — | 1 (`skin-pigmentation-tanning-slc45a2-rs16891982`) | — |
| 50 | `pmid:18065779` | [Open](https://pubmed.ncbi.nlm.nih.gov/18065779/) | — | 1 (`hair-thickness-edar-rs3827760`) | — |
| 51 | `pmid:18172690` | [Open](https://pubmed.ncbi.nlm.nih.gov/18172690/) | — | 1 (`eye-color-herc2-rs12913832`) | — |
| 52 | `pmid:18252895` | [Open](https://pubmed.ncbi.nlm.nih.gov/18252895/) | — | 1 (`type-1-diabetes-hla-dr3-dr4`) | — |
| 53 | `pmid:18264097` | [Open](https://pubmed.ncbi.nlm.nih.gov/18264097/) | — | 1 (`prostate-cancer-msmb-rs10993994`) | — |
| 54 | `pmid:18366057` | [Open](https://pubmed.ncbi.nlm.nih.gov/18366057/) | — | 1 (`melanoma-mc1r-r151c`) | — |
| 55 | `pmid:18385738` | [Open](https://pubmed.ncbi.nlm.nih.gov/18385738/) | — | 1 (`lung-cancer-chrna3-rs1051730`) | — |
| 56 | `pmid:18385739` | [Open](https://pubmed.ncbi.nlm.nih.gov/18385739/) | — | 1 (`nicotine-dependence-chrna5-rs16969968`) | — |
| 57 | `pmid:18454148` | [Open](https://pubmed.ncbi.nlm.nih.gov/18454148/) | — | 1 (`obesity-mc4r-rs17782313`) | — |
| 58 | `pmid:18539534` | [Open](https://pubmed.ncbi.nlm.nih.gov/18539534/) | — | 1 (`lrrk2-g2019s-parkinsons`) | — |
| 59 | `pmid:18560005` | [Open](https://pubmed.ncbi.nlm.nih.gov/18560005/) | — | 1 (`hdl-cholesterol-cetp-taqib`) | — |
| 60 | `pmid:18567894` | [Open](https://pubmed.ncbi.nlm.nih.gov/18567894/) | — | 1 (`fsh-levels-fshb-promoter-rs10835638`) | — |
| 61 | `pmid:18677311` | [Open](https://pubmed.ncbi.nlm.nih.gov/18677311/) | — | 1 (`schizophrenia-association-znf804a-rs1344706`) | — |
| 62 | `pmid:18704500` | [Open](https://pubmed.ncbi.nlm.nih.gov/18704500/) | — | 1 (`hair-thickness-edar-rs3827760`) | — |
| 63 | `pmid:18705688` | [Open](https://pubmed.ncbi.nlm.nih.gov/18705688/) | — | 1 (`cannabis-dependence-cnr1-rs2023239`) | — |
| 64 | `pmid:18765803` | [Open](https://pubmed.ncbi.nlm.nih.gov/18765803/) | — | 1 (`longevity-foxo3-rs2802292`) | — |
| 65 | `pmid:18776141` | [Open](https://pubmed.ncbi.nlm.nih.gov/18776141/) | — | 1 (`adiponectin-adipoq-rs17300539`) | — |
| 66 | `pmid:18776911` | [Open](https://pubmed.ncbi.nlm.nih.gov/18776911/) | — | 1 (`vitamin-b12-fut2-rs602662`) | — |
| 67 | `pmid:18820647` | [Open](https://pubmed.ncbi.nlm.nih.gov/18820647/) | — | 1 (`fatty-liver-pnpla3-rs738409`) | — |
| 68 | `pmid:18849991` | [Open](https://pubmed.ncbi.nlm.nih.gov/18849991/) | — | 1 (`male-pattern-baldness-20p11-rs1160312`) | — |
| 69 | `pmid:18978790` | [Open](https://pubmed.ncbi.nlm.nih.gov/18978790/) | — | 1 (`lung-cancer-tert-rs2736100`) | — |
| 70 | `pmid:19047183` | [Open](https://pubmed.ncbi.nlm.nih.gov/19047183/) | — | 1 (`age-related-hearing-grm7`) | — |
| 71 | `pmid:19060907` | [Open](https://pubmed.ncbi.nlm.nih.gov/19060907/) | — | 1 (`fasting-glucose-mtnr1b-rs10830963`) | — |
| 72 | `pmid:19148276` | [Open](https://pubmed.ncbi.nlm.nih.gov/19148276/) | — | 1 (`omega-3-conversion-fads1-rs174537`) | — |
| 73 | `pmid:19165225` | [Open](https://pubmed.ncbi.nlm.nih.gov/19165225/) | — | 1 (`tp53-codon-72-rs1042522`) | — |
| 74 | `pmid:19196970` | [Open](https://pubmed.ncbi.nlm.nih.gov/19196970/) | — | 1 (`longevity-foxo3-rs2802292`) | — |
| 75 | `pmid:19414484` | [Open](https://pubmed.ncbi.nlm.nih.gov/19414484/) | — | 1 (`gilbert-syndrome-ugt1a1-rs887829`) | — |
| 76 | `pmid:19448619` | [Open](https://pubmed.ncbi.nlm.nih.gov/19448619/) | — | 1 (`age-at-menopause-mcm8`) | — |
| 77 | `pmid:19448621` | [Open](https://pubmed.ncbi.nlm.nih.gov/19448621/) | — | 1 (`age-at-menopause-mcm8`) | — |
| 78 | `pmid:19448623` | [Open](https://pubmed.ncbi.nlm.nih.gov/19448623/) | — | 1 (`age-at-menarche-lin28b`) | — |
| 79 | `pmid:19559618` | [Open](https://pubmed.ncbi.nlm.nih.gov/19559618/) | — | 1 (`sweet-taste-sensitivity-tas1r3`) | — |
| 80 | `pmid:19578367` | [Open](https://pubmed.ncbi.nlm.nih.gov/19578367/) | — | 1 (`lung-cancer-tert-rs2736100`) | — |
| 81 | `pmid:19628476` | [Open](https://pubmed.ncbi.nlm.nih.gov/19628476/) | — | 1 (`lung-cancer-chrna3-rs1051730`) | — |
| 82 | `pmid:19734900` | [Open](https://pubmed.ncbi.nlm.nih.gov/19734900/) | — | 1 (`insulin-resistance-irs1-rs2943641`) | — |
| 83 | `pmid:19734901` | [Open](https://pubmed.ncbi.nlm.nih.gov/19734901/) | — | 1 (`unc13a-als-susceptibility`) | — |
| 84 | `pmid:19734902` | [Open](https://pubmed.ncbi.nlm.nih.gov/19734902/) | — | 1 (`clu-rs11136000-alzheimers`) | — |
| 85 | `pmid:19820699` | [Open](https://pubmed.ncbi.nlm.nih.gov/19820699/) | — | 1 (`iron-status-tmprss6-rs855791`) | — |
| 86 | `pmid:19836008` | [Open](https://pubmed.ncbi.nlm.nih.gov/19836008/) | — | 1 (`lung-cancer-tert-rs2736100`) | — |
| 87 | `pmid:19846850` | [Open](https://pubmed.ncbi.nlm.nih.gov/19846850/) | — | 1 (`gba1-n370s-parkinsons`) | — |
| 88 | `pmid:19896111` | [Open](https://pubmed.ncbi.nlm.nih.gov/19896111/) | — | 1 (`hair-curl-tchh-rs11803731`) | — |
| 89 | `pmid:19901143` | [Open](https://pubmed.ncbi.nlm.nih.gov/19901143/) | — | 1 (`saturated-fat-bmi-apoa2-rs5082`) | — |
| 90 | `pmid:19915575` | [Open](https://pubmed.ncbi.nlm.nih.gov/19915575/) | — | 1 (`mapt-h1-h2-tauopathy`) | — |
| 91 | `pmid:20032323` | [Open](https://pubmed.ncbi.nlm.nih.gov/20032323/) | — | 1 (`lipoprotein-a-lpa-rs10455872`) | — |
| 92 | `pmid:20154673` | [Open](https://pubmed.ncbi.nlm.nih.gov/20154673/) | — | 1 (`tmem106b-ftd-modifier`) | — |
| 93 | `pmid:20418890` | [Open](https://pubmed.ncbi.nlm.nih.gov/20418890/) | — | 1 (`smoking-initiation-bdnf-rs6265`) | — |
| 94 | `pmid:20519558` | [Open](https://pubmed.ncbi.nlm.nih.gov/20519558/) | — | 1 (`vitamin-c-slc23a1-rs33972313`) | — |
| 95 | `pmid:20686566` | [Open](https://pubmed.ncbi.nlm.nih.gov/20686566/) | — | 1 (`ldl-cholesterol-sort1-rs599839`) | — |
| 96 | `pmid:20935630` | [Open](https://pubmed.ncbi.nlm.nih.gov/20935630/) | — | 1 (`weight-loss-diet-response-gipr-rs2287019`) | — |
| 97 | `pmid:20953190` | [Open](https://pubmed.ncbi.nlm.nih.gov/20953190/) | — | 1 (`psoriasis-hla-c-0602`) | — |
| 98 | `pmid:21151128` | [Open](https://pubmed.ncbi.nlm.nih.gov/21151128/) | — | 1 (`polycystic-ovary-syndrome-dennd1a`) | — |
| 99 | `pmid:21490707` | [Open](https://pubmed.ncbi.nlm.nih.gov/21490707/) | — | 1 (`caffeine-intake-ahr-rs4410790`) | — |
| 100 | `pmid:21497796` | [Open](https://pubmed.ncbi.nlm.nih.gov/21497796/) | — | 1 (`alcohol-dependence-adh1b-rs1229984`) | — |
| 101 | `pmid:21666692` | [Open](https://pubmed.ncbi.nlm.nih.gov/21666692/) | — | 1 (`cold-sensitivity-trpm8`) | — |
| 102 | `pmid:21685912` | [Open](https://pubmed.ncbi.nlm.nih.gov/21685912/) | — | 1 (`mapt-h1-h2-tauopathy`) | — |
| 103 | `pmid:21743469` | [Open](https://pubmed.ncbi.nlm.nih.gov/21743469/) | — | 1 (`ankylosing-spondylitis-hla-b27`) | — |
| 104 | `pmid:22105623` | [Open](https://pubmed.ncbi.nlm.nih.gov/22105623/) | — | 1 (`sleep-duration-abcc9-rs11046205`) | — |
| 105 | `pmid:22237064` | [Open](https://pubmed.ncbi.nlm.nih.gov/22237064/) | — | 1 (`weight-loss-diet-response-gipr-rs2287019`) | — |
| 106 | `pmid:22885925` | [Open](https://pubmed.ncbi.nlm.nih.gov/22885925/) | — | 1 (`polycystic-ovary-syndrome-dennd1a`) | — |
| 107 | `pmid:23104006` | [Open](https://pubmed.ncbi.nlm.nih.gov/23104006/) | — | 1 (`endometriosis-wnt4-region`) | — |
| 108 | `pmid:23201972` | [Open](https://pubmed.ncbi.nlm.nih.gov/23201972/) | — | 1 (`stress-response-fkbp5-rs1360780`) | — |
| 109 | `pmid:23817569` | [Open](https://pubmed.ncbi.nlm.nih.gov/23817569/) | — | 1 (`allergic-sensitization-il13`) | — |
| 110 | `pmid:24146964` | [Open](https://pubmed.ncbi.nlm.nih.gov/24146964/) | — | 1 (`age-related-hearing-grm7`) | — |
| 111 | `pmid:24162737` | [Open](https://pubmed.ncbi.nlm.nih.gov/24162737/) | — | 1 (`bin1-rs6733839-alzheimers`) | — |
| 112 | `pmid:24267888` | [Open](https://pubmed.ncbi.nlm.nih.gov/24267888/) | — | 1 (`freckling-sun-sensitivity-irf4-rs12203592`) | — |
| 113 | `pmid:24385136` | [Open](https://pubmed.ncbi.nlm.nih.gov/24385136/) | — | 1 (`tmem106b-ftd-modifier`) | — |
| 114 | `pmid:24465030` | [Open](https://pubmed.ncbi.nlm.nih.gov/24465030/) | — | 1 (`air-pollution-response-gstp1`) | — |
| 115 | `pmid:2475911` | [Open](https://pubmed.ncbi.nlm.nih.gov/2475911/) | — | 1 (`cystic-fibrosis-cftr-f508del-informational`) | — |
| 116 | `pmid:24880339` | [Open](https://pubmed.ncbi.nlm.nih.gov/24880339/) | — | 1 (`blond-hair-kitlg-rs12821256`) | — |
| 117 | `pmid:25064009` | [Open](https://pubmed.ncbi.nlm.nih.gov/25064009/) | — | 1 (`snca-rs356182-parkinsons`) | — |
| 118 | `pmid:25201053` | [Open](https://pubmed.ncbi.nlm.nih.gov/25201053/) | — | 1 (`chronotype-per3-rs228697`) | — |
| 119 | `pmid:25231870` | [Open](https://pubmed.ncbi.nlm.nih.gov/25231870/) | — | 1 (`age-at-menarche-lin28b`) | — |
| 120 | `pmid:25628336` | [Open](https://pubmed.ncbi.nlm.nih.gov/25628336/) | — | 1 (`motion-sickness-susceptibility`) | — |
| 121 | `pmid:25785999` | [Open](https://pubmed.ncbi.nlm.nih.gov/25785999/) | — | 1 (`longevity-sirt1-rs7895833`) | — |
| 122 | `pmid:25801146` | [Open](https://pubmed.ncbi.nlm.nih.gov/25801146/) | — | 1 (`cyp3a5-rs776746-one-position`) | — |
| 123 | `pmid:26062626` | [Open](https://pubmed.ncbi.nlm.nih.gov/26062626/) | — | 1 (`lrrk2-g2019s-parkinsons`) | — |
| 124 | `pmid:26105758` | [Open](https://pubmed.ncbi.nlm.nih.gov/26105758/) | — | 1 (`earlobe-attachment-edar`) | — |
| 125 | `pmid:26392368` | [Open](https://pubmed.ncbi.nlm.nih.gov/26392368/) | — | 1 (`opioid-response-oprm1-rs1799971`) | — |
| 126 | `pmid:26835600` | [Open](https://pubmed.ncbi.nlm.nih.gov/26835600/) | — | 1 (`morning-chronotype-rgs16-rs516134`) | — |
| 127 | `pmid:27132594` | [Open](https://pubmed.ncbi.nlm.nih.gov/27132594/) | — | 1 (`dizygotic-twinning-fshb-region`) | — |
| 128 | `pmid:27494321` | [Open](https://pubmed.ncbi.nlm.nih.gov/27494321/) | — | 1 (`sleep-duration-abcc9-rs11046205`) | — |
| 129 | `pmid:27911795` | [Open](https://pubmed.ncbi.nlm.nih.gov/27911795/) | — | 1 (`alcohol-consumption-klb-rs11940694`) | — |
| 130 | `pmid:27965198` | [Open](https://pubmed.ncbi.nlm.nih.gov/27965198/) | — | 1 (`asparagus-odor-detection-or2m7`) | — |
| 131 | `pmid:28537267` | [Open](https://pubmed.ncbi.nlm.nih.gov/28537267/) | — | 1 (`endometriosis-wnt4-region`) | — |
| 132 | `pmid:28639421` | [Open](https://pubmed.ncbi.nlm.nih.gov/28639421/) | — | 1 (`lrrk2-g2019s-parkinsons`) | — |
| 133 | `pmid:29152729` | [Open](https://pubmed.ncbi.nlm.nih.gov/29152729/) | — | 1 (`dpyd-rs3918290-one-position`) | — |
| 134 | `pmid:29198719` | [Open](https://pubmed.ncbi.nlm.nih.gov/29198719/) | — | 1 (`earlobe-attachment-edar`) | — |
| 135 | `pmid:29723195` | [Open](https://pubmed.ncbi.nlm.nih.gov/29723195/) | — | 1 (`cold-sensitivity-trpm8`) | — |
| 136 | `pmid:30368160` | [Open](https://pubmed.ncbi.nlm.nih.gov/30368160/) | — | 1 (`unc13a-als-susceptibility`) | — |
| 137 | `pmid:30625151` | [Open](https://pubmed.ncbi.nlm.nih.gov/30625151/) | — | 1 (`endurance-trainability-ppargc1a-rs8192678`) | — |
| 138 | `pmid:30718901` | [Open](https://pubmed.ncbi.nlm.nih.gov/30718901/) | — | 1 (`depression-gwas-olfm4-rs12552`) | — |
| 139 | `pmid:31413261` | [Open](https://pubmed.ncbi.nlm.nih.gov/31413261/) | — | 1 (`longevity-apoe-e2-e4`) | — |
| 140 | `pmid:31873179` | [Open](https://pubmed.ncbi.nlm.nih.gov/31873179/) | — | 1 (`cold-sensitivity-trpm8`) | — |
| 141 | `pmid:31902620` | [Open](https://pubmed.ncbi.nlm.nih.gov/31902620/) | — | 1 (`ankylosing-spondylitis-hla-b27`) | — |
| 142 | `pmid:35152405` | [Open](https://pubmed.ncbi.nlm.nih.gov/35152405/) | — | 1 (`slco1b1-rs4149056-one-position`) | — |
| 143 | `pmid:36760791` | [Open](https://pubmed.ncbi.nlm.nih.gov/36760791/) | — | 1 (`misophonia-chewing-sounds-tenm2`) | — |
| 144 | `pmid:7565971` | [Open](https://pubmed.ncbi.nlm.nih.gov/7565971/) | — | 1 (`gilbert-syndrome-ugt1a1-rs887829`) | — |
| 145 | `pmid:7647779` | [Open](https://pubmed.ncbi.nlm.nih.gov/7647779/) | — | 1 (`mthfr-c677t-homocysteine`) | — |
| 146 | `pmid:8136829` | [Open](https://pubmed.ncbi.nlm.nih.gov/8136829/) | — | 1 (`longevity-apoe-e2-e4`) | — |
| 147 | `pmid:8896566` | [Open](https://pubmed.ncbi.nlm.nih.gov/8896566/) | — | 1 (`organophosphate-sensitivity-pon1`) | — |
| 148 | `pmid:8916933` | [Open](https://pubmed.ncbi.nlm.nih.gov/8916933/) | — | 1 (`prothrombin-g20210a-rs1799963`) | — |
| 149 | `pmid:9689128` | [Open](https://pubmed.ncbi.nlm.nih.gov/9689128/) | — | 1 (`opioid-response-oprm1-rs1799971`) | — |
| 150 | `pmid:9779516` | [Open](https://pubmed.ncbi.nlm.nih.gov/9779516/) | — | 1 (`chronotype-clock-rs1801260`) | — |

## 2. Non-template claim sentences awaiting human verdict (`docs/claim-surface-backlog.json`)

| # | Surface | Source file | Key | Text |
| --- | --- | --- | --- | --- |
| 1 | `copilot-context` | `src/copy/copilot/refusals.ts` | `` | I can explain what your reports say and which studies they rest on. |
| 2 | `copilot-context` | `src/copy/copilot/system-prompts.ts` | `` | Frame everything as association and probability shift, with effect sizes where available. - Ground every substantive claim in the user's own data via the tools, and cite which report or variant it came from (e.g. "your Caffeine metabolism report (rs762551, genotype A/A)"). |
| 3 | `copilot-context` | `src/copy/copilot/system-prompts.ts` | `` | Coverage counts are not risk; do not turn them into one. |
| 4 | `copilot-context` | `src/copy/copilot/system-prompts.ts` | `` | Never invent genotypes — only report what tools return. - Sensitive topics (cancer, neurodegeneration, mental health, reproductive decisions): extra care, remind the user this is one small factor, and suggest a clinician or genetic counselor for decisions. - Refuse requests to diagnose, prescribe, or interpret data of people other than the account holder. - Never say an embryo is better, best or recommended, never rank embryos, never advise what to do with one, and never predict or disclose an embryo's sex. - State no number that the tools did not return this turn, and cite nothing beyond the citations the tools returned. - A score marked unavailable cannot support a percentile, rank, high/low tendency or personal risk. |
| 5 | `copilot-context` | `src/lib/copilot/own-chat-route.ts` | `` | No personal score, rank, percentile or risk is available. |
| 6 | `embryo-card` | `src/copy/embryos/compare.ts` | `` | of this score’s positions were found. |
| 7 | `embryo-card` | `src/copy/embryos/compare.ts` | `` | Too little of this score is in the file the laboratory sent to give a number. fact of fact positions were found. |
| 8 | `embryo-card` | `src/copy/embryos/tradeoffs.ts` | `` | fact has the lowest fact risk and the highest fact risk. |
| 9 | `portrait` | `src/copy/family/health-picture.ts` | `` | — a 1 in 4 chance — that a child inherits both copies. |
| 10 | `portrait` | `src/copy/family/health-picture.ts` | `` | Each pregnancy is independent; this is not 1 in 4 of your children. |
| 11 | `portrait` | `src/copy/family/portrait.ts` | `` | Fewer than 1 in 100 — but not zero. |
| 12 | `portrait` | `src/copy/family/portrait.ts` | `` | This is routine care, not a risk to the pregnancy. |
| 13 | `portrait` | `src/copy/family/portrait.ts` | `` | A file for fact that covers more of the changes known to cause this condition. |
| 14 | `portrait` | `src/copy/family/portrait.ts` | `` | This is not zero risk: your files do not cover every variant known to cause this condition. |
| 15 | `portrait` | `src/copy/family/portrait.ts` | `` | Both files cover the one change known to cause this condition. |
| 16 | `portrait` | `src/copy/family/portrait.ts` | `` | Both files cover fact of the fact changes known to cause this condition. |
| 17 | `portrait` | `src/copy/family/portrait.ts` | `` | Disease risk for a hypothetical child from polygenic scores. |
| 18 | `report-copy` | `src/components/reports/sensitive-gate.tsx` | `` | This report may show a serious health risk. |
| 19 | `report-copy` | `src/components/results/ancestry/regional-ancestry-regions.tsx` | `` | This reference combines samples from study groups. |
| 20 | `report-copy` | `src/copy/genome/data.ts` | `` | Consumer DNA chip files also cannot rule out inherited cancer risk. |
| 21 | `report-copy` | `src/copy/genome/data.ts` | `` | Try an rsID (rs123...), a gene symbol (CYP1A2), or a position (chr15:74749576). |
| 22 | `report-copy` | `src/copy/regional-ancestry.ts` | `` | Oceania uses only two study groups. |
| 23 | `report-copy` | `src/copy/regional-ancestry.ts` | `` | Study groups are comparison sets, not identities. |
| 24 | `report-copy` | `src/copy/regional-ancestry.ts` | `` | The fact-marker panel uses fact reference samples from fact study groups in the gnomAD HGDP+1kGP release. |
| 25 | `report-copy` | `src/copy/reports/basis.ts` | `` | A source may be a study or a guideline. |
| 26 | `report-copy` | `src/copy/reports/evidence.ts` | `` | Seen in only one study, or in studies that do not yet agree. |
| 27 | `report-copy` | `src/copy/reports/evidence.ts` | `` | Seen in more than one study and checked by comparing brothers and sisters. |
| 28 | `report-copy` | `src/copy/reports/evidence.ts` | `` | Seen in more than one study, but not yet checked by comparing brothers and sisters. |
| 29 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to lower activity of the enzyme that breaks down milk sugar after childhood. |
| 30 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Abstract: dry earwax association and dominance of the wet type |
| 31 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to keeping the enzyme that breaks down milk sugar active in adulthood. |
| 32 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to noticing the asparagus odor less often. |
| 33 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to dry, flaky earwax. |
| 34 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows the form found in a DNA pattern linked to tasting a bitter test chemical more strongly. |
| 35 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file does not show the common ALDH2 change linked to alcohol flushing. |
| 36 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows two copies of a form linked to less frequent reports of soapy-tasting cilantro. |
| 37 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows the form found in a DNA pattern linked to tasting a bitter test chemical less strongly. |
| 38 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | The study asked about urine. |
| 39 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows one copy of a form linked to more reports of sneezing in bright light. |
| 40 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Most people with it in the study still noticed the odor. |
| 41 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to noticing an odor after asparagus. |
| 42 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | It does not tell you whether dairy causes symptoms. |
| 43 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows two copies of a form linked to noticing a soapy taste in cilantro. |
| 44 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Table 2 and Methods: per-A association with self-reported soapiness |
| 45 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows one copy of a form linked to less frequent reports of soapy-tasting cilantro. |
| 46 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Abstract: association with biochemically verified lactase activity |
| 47 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows two copies of a form linked to very low ALDH2 activity. |
| 48 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows the form linked to fewer reports of sneezing in bright light. |
| 49 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows two copies of a form linked to more reports of sneezing in bright light. |
| 50 | `report-copy` | `src/copy/reports/personal-previews.ts` | `` | Your file shows a form linked to wet, sticky earwax. |
| 51 | `report-copy` | `src/copy/reports/strings.ts` | `` | Links between DNA and traits found in studies. |
| 52 | `report-copy` | `src/copy/reports/strings.ts` | `` | Common DNA changes linked to a higher or lower chance of some cancers. |
| 53 | `report-copy` | `src/copy/reports/study-context.ts` | `` | What the study measured |
| 54 | `report-copy` | `src/copy/reports/study-context.ts` | `` | People in the study |
| 55 | `report-copy` | `src/copy/reports/study-context.ts` | `` | What the study found |
| 56 | `report-copy` | `src/copy/reports/study-context.ts` | `` | About this study, not a personal result. |
| 57 | `report-copy` | `src/copy/reports/study-context.ts` | `` | Not recorded in this study summary. |
