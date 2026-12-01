# Data and methods

## Overview

We use local homelessness counts alongside data on housing, population, jobs, and other conditions to study how homelessness varies across places and over time. The agencies that collect these data often draw their maps differently. For example, a homelessness count may cover the area served by a local network of providers, while a jobs estimate covers a metropolitan area. We match the areas and dates before comparing the numbers. Each finding explains which datasets it uses and how it makes that match.

- [Metropolitan statistical areas](#metropolitan-statistical-areas)
- [Continuums of Care](#continuums-of-care)
- [Data sources](#data-sources)
- [Geographic crosswalks](#geographic-crosswalks)
- [Matching dates and versions](#matching-dates-and-versions)
- [Study-specific methods](#study-specific-methods)

## Metropolitan statistical areas

A **metropolitan statistical area**, or **MSA**, is a group of one or more counties or county equivalents that make up a metro area for federal statistics. The U.S. Office of Management and Budget defines MSAs around urban areas of at least 50,000 people. It also includes nearby counties with strong commuting ties to the center. An MSA can include suburbs, rural areas, and counties in more than one state. Its boundaries can change when OMB revises the definitions. [Census Bureau glossary and definitions](https://www.census.gov/programs-surveys/metro-micro/about/glossary.html).

## Continuums of Care

A **Continuum of Care**, or **CoC**, is a local or regional network that coordinates the response to homelessness. It generally brings together service providers, local governments, and community partners. HUD also uses the term for the geographic reporting area assigned to the network. A CoC can cover a city, multiple counties, or the parts of a state outside its other CoCs. A metro can overlap multiple CoCs, and a CoC can serve communities in several metros or outside metro areas. CoC boundaries and reporting arrangements can change over time. [HUD Continuum of Care program](https://www.hud.gov/program_offices/comm_planning/coc), [HUD grantee area maps](https://catalog.data.gov/dataset/continuum-of-care-coc-grantee-areas).

## Data sources

The following are common sources and examples of other available inputs. Each finding identifies the sources it uses. The [source index](/sources/) lists datasets cited by findings and their terms of use.

### Homelessness counts and services

- **Point-in-Time count (PIT).** CoCs report how many people they count or estimate to be experiencing homelessness on a designated night, usually in January. The count distinguishes people in shelters or other qualifying programs from people in unsheltered locations. Count methods and coverage vary, especially for people who are harder to locate. The PIT measures homelessness on one night. [HUD PIT and HIC data](https://www.huduser.gov/portal/datasets/ahar.html).
- **Housing Inventory Count (HIC).** CoCs report the beds and units available in qualifying programs around the time of the PIT. The inventory covers several program types, including emergency shelter, transitional housing, and permanent housing programs. Studies select the categories that match the research question. HIC describes capacity. PIT describes people. [HUD PIT and HIC data](https://www.huduser.gov/portal/datasets/ahar.html).
- **System Performance Measures.** HUD also publishes CoC-level measures drawn from administrative service records, such as how long people experience homelessness and whether they return to homelessness after exiting to permanent housing. [HUD system performance data](https://www.huduser.gov/portal/datasets/ahar.html).

### Population, housing, and local conditions

- **Population and household characteristics.** The Census Bureau's American Community Survey (ACS) provides estimates of income, poverty, rents paid, and other characteristics. One-year estimates cover larger places, including eligible metros. Five-year estimates pool responses over five calendar years and cover smaller areas such as census tracts. The Census Population Estimates Program provides annual county population estimates. Decennial census block counts and digital boundary files help match areas. [ACS estimates](https://www.census.gov/programs-surveys/acs/guidance/estimates.html), [population estimates](https://www.census.gov/programs-surveys/popest/data/tables.html), [census block data](https://www.census.gov/programs-surveys/decennial-census/about/rdo/summary-files.html), [TIGER/Line boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html).
- **Housing market.** Zillow's Observed Rent Index measures trends in market rents using rental listings. HUD Fair Market Rents are estimates used for housing programs. The Census Bureau's Building Permits Survey tracks housing units authorized by permits. These measures capture different parts of the housing market. [Zillow research data](https://www.zillow.com/research/data/), [HUD Fair Market Rents](https://www.huduser.gov/portal/datasets/fmr.html), [Census Building Permits Survey](https://www.census.gov/construction/bps/).
- **Labor market.** The Bureau of Labor Statistics' Local Area Unemployment Statistics provide employment and unemployment estimates, labor force totals, and unemployment rates by where people live. Its Quarterly Census of Employment and Wages provides covered employment and wage data by where employers operate. [Local Area Unemployment Statistics](https://www.bls.gov/lau/laumthd.htm), [Quarterly Census of Employment and Wages](https://www.bls.gov/cew/).
- **Other local conditions.** Depending on the question, studies can draw on eviction filings, migration, weather, health, or policy data. Coverage and definitions vary by provider. [HHP-Lab covariate catalog](https://github.com/mlmcconnell1/HHP-Lab/blob/main/hhplab/covariates/catalog.py).

## Geographic crosswalks

A **crosswalk** is a table that maps one set of boundaries or identifiers to another. The right method depends on the source and the question.

1. **Use reported totals where the areas already match.** When sources report for the same metro or CoC, we can join on the geographic code and time period after checking the boundary versions. For county-level counts, we can match county codes (FIPS) to an OMB metro definition and sum the counties that belong to the metro. Where counts and denominators are available, we can combine them before calculating a rate.
2. **Match and combine whole CoCs when coverage is close.** We can overlay the metro and CoC boundaries with census blocks to estimate how much of each CoC's population lives in the metro and how much of the metro's population lives in the selected CoCs. Where a boundary splits a block, we can estimate the population on each side using its share of the block's area. If both population checks meet the study's criteria, we can sum the full reported CoC counts. High population overlap still leaves room for a shelter or an unsheltered count location to fall on the other side of a boundary. We review reporting-area changes when they could affect the comparison. [Example HHP-Lab overlap recipe](https://github.com/mlmcconnell1/HHP-Lab/blob/main/recipes/msa-coc-overlap-sites-2024.yaml).
3. **Estimate the split where the analysis allows it.** When an area crosses a boundary, some analyses use weights to allocate part of a reported total to each area. For example, weighting a CoC count by the share of its resident population inside a metro assumes that the same share of the people counted lived inside the metro. The resulting numbers are estimates. [Example HHP-Lab crosswalk recipe](https://github.com/mlmcconnell1/HHP-Lab/blob/main/recipes/examples/msa-fractional-pit-rollup-2020-2021.yaml).

## Matching dates and versions

A January homelessness count, a July population estimate, and an annual unemployment rate describe different periods. A study may pair the January count with a prior-year measure or use the same calendar month across years. For multi-year comparisons we record the reference period, data release, and boundary version. We also check whether changes in count methods, geographic coverage, or definitions could affect comparisons. A reported zero is a data value. An unavailable or suppressed observation is treated as missing.

## Study-specific methods

For a particular result, use the finding's evidence and methods to check the exact years, places, source releases, overlap requirements, exclusions, and statistical model. For example, the shelter-capacity study documents its 99% population-overlap criteria and the year-pairs and triplets it could use. Other studies can use different geographies and matching rules. When a study measures an association, several factors can contribute to it. The study design determines what we can conclude. [Shelter-capacity data and methods](https://github.com/mlmcconnell1/HHP-Lab/blob/main/docs/shelter-capacity-data-and-methods.md), [reader guide](/how-to-read/).
