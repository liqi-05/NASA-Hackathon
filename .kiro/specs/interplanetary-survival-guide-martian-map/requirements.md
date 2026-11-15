# Requirements Document

## Introduction

The Interplanetary Survival Guide: Martian Map is a browser-based, interactive 3D visualization built for the NASA Space Apps Challenge 2026. It renders a Mars globe using CesiumJS with real NASA Mars Trek basemap imagery (Viking colorized global mosaic) and MOLA-derived elevation, presented as a clean "planet in space" view in the style of modern interactive Mars viewers (NASA Mars Trek, SatFleet Live, Orbital Radar, azmth.space).

The primary interaction is a set of curated, clickable space-element markers (points of interest) on the Martian surface. Selecting a marker flies the camera in to frame the site and opens an information card that combines the site's narrative with a location-specific survival report (elevation, nearest water-ice, hazard rating, resource hints, temperature). Survival-relevant datasets (water/ice, candidate sites, steep slopes, dust-storm-prone regions, extreme-cold zones, mineral/resource hints, temperature) are used as inputs to the survival report rather than being drawn as raw overlays on the globe, keeping the globe view uncluttered.

The application is a static JS/TS web frontend with no required backend, designed to run and demo easily for a solo developer during a weekend hackathon. It prefers real NASA/USGS Mars data via tile services but supports demo-safe fallback datasets so every data path remains buildable and demoable. The interactive Mars globe plus the clickable POI markers and their survival-report cards are the must-have slice; everything degrades gracefully to bundled fallbacks so a demoable product always exists.

## Glossary

- **Martian_Map**: The overall web application that renders the Mars globe and handles user interaction.
- **Globe_Renderer**: The CesiumJS-based component that renders the 3D Mars globe with basemap imagery, MOLA terrain, deep-space backdrop, and camera navigation.
- **Camera_Navigation**: The Globe_Renderer behaviors that move the camera, including free drag/zoom/rotate/tilt and programmatic fly-to transitions (orbit framing and site approach).
- **POI_System**: The component that manages curated points-of-interest markers and their selection state for the guided narrative.
- **POI_Marker**: A clickable space-element icon rendered on the Martian surface for a curated POI.
- **Site_Card**: The information card shown when a POI is selected, combining the POI narrative with the location's Survival_Report.
- **Sites_List**: The UI list of curated POIs that lets the user select a site without first finding its marker on the globe.
- **Survival_Report**: The location-specific data section (elevation, nearest water-ice, hazard rating, resource hints, temperature) shown inside the Site_Card.
- **Data_Provider**: The component that supplies dataset data, preferring remote NASA/USGS sources and falling back to bundled sample datasets.
- **Config_Loader**: The component that reads runtime configuration, including the Cesium ion token, from environment variables.
- **Survival_Datasets**: The datasets that back the Survival_Report: water/ice deposits, candidate landing/base sites, steep slopes, dust-storm-prone regions, extreme-cold zones, mineral/resource hints, and temperature.
- **MOLA**: Mars Orbiter Laser Altimeter; the source of Mars elevation data.
- **Mars_Trek**: NASA's public-domain planetary tile service (trek.nasa.gov), source of the Viking colorized basemap and MOLA elevation/relief tiles.
- **POI**: A curated point of interest with a fixed location, title, subtitle, descriptive content, and a space-element icon key.
- **Hazard_Rating**: A categorical assessment (Low, Moderate, High) derived from hazard dataset values at a location.
- **Fallback_Dataset**: A bundled static sample dataset (for example GeoJSON) used when a remote data source is unavailable or not configured.
- **Submission_Deliverables**: The set of committed documentation artifacts in the repository `docs/` folder required by the NASA Space Apps Challenge project submission, comprising a data-sources document, an AI-tools disclosure document, a project summary, a detailed project description, and a demo script.
- **Data_Sources_Document**: A committed document listing every NASA and USGS dataset and tool used by the Martian_Map, each with a link, and indicating whether the corresponding data path used real remote data or a Fallback_Dataset.
- **AI_Tools_Disclosure**: A committed document disclosing the AI tools used while producing the project.
- **Project_Summary**: A committed one-sentence, at-most-150-character high-level summary of the project.
- **Project_Description**: A committed detailed description of what the project does, how it works, and what was built.
- **Demo_Script**: A committed ~30-second guided narrative that walks through a curated-POI click-through for the demo.

## Requirements

### Requirement 1: Interactive 3D Mars Globe

**User Story:** As a judge viewing the demo, I want to see an interactive 3D Mars globe with real terrain and natural color, so that I can explore the Martian surface in a recognizable, navigable form.

#### Acceptance Criteria

1. WHEN the Martian_Map finishes loading, THE Globe_Renderer SHALL display a 3D Mars globe with natural-color NASA Mars Trek basemap imagery.
2. WHEN the Globe_Renderer renders the globe, THE Globe_Renderer SHALL apply MOLA-derived elevation to the globe surface.
3. WHEN a user performs a drag, zoom, rotate, or tilt input, THE Camera_Navigation SHALL update the displayed view to reflect the input.
4. IF Mars basemap imagery from the remote source is unavailable, THEN THE Globe_Renderer SHALL render the globe using a Fallback_Dataset basemap.
5. IF MOLA elevation from the remote source is unavailable, THEN THE Globe_Renderer SHALL render the globe with a flat ellipsoid surface and continue operation.
6. THE Globe_Renderer SHALL present the globe against a deep-space backdrop and SHALL NOT render decorative orbital rings or other elements that visually detach from the planet.
7. WHILE the Martian_Map is still loading the Martian surface, THE Martian_Map SHALL display a loading indicator and SHALL replace it with the globe once the surface is ready.

### Requirement 2: Environment-Based Configuration and Secrets

**User Story:** As a solo developer running the demo, I want secrets and configuration kept in environment variables, so that the project runs locally without exposing credentials in source.

#### Acceptance Criteria

1. WHEN the Martian_Map starts, THE Config_Loader SHALL read the Cesium ion token from an environment variable.
2. IF the Cesium ion token environment variable is absent, THEN THE Config_Loader SHALL log a configuration warning and continue startup using data sources that do not require the token.
3. THE Config_Loader SHALL read every external data source URL and credential from environment variables.
4. THE Martian_Map repository SHALL include a committed `.env.example` file that documents every required environment variable by name.

### Requirement 3: Camera Navigation and Site Approach

**User Story:** As a presenter, I want the camera to fly from an orbital overview down to a framed close view of a selected site, so that the demo moves smoothly like modern Mars viewers rather than jumping.

#### Acceptance Criteria

1. WHEN the globe first loads, THE Camera_Navigation SHALL frame the planet in an orbital overview.
2. WHEN a user selects a POI, THE Camera_Navigation SHALL fly the camera from its current view to frame the selected POI's location.
3. WHEN the Camera_Navigation frames a selected site, THE Camera_Navigation SHALL approach from a tilted vantage above the surface rather than a strict top-down view.
4. THE Camera_Navigation SHALL constrain the camera so that normal navigation and site approaches keep the globe within view and do not pass through or below the terrain surface.

### Requirement 4: Survival Datasets and Fallback

**User Story:** As a judge, I want the survival report to draw on real Mars survival data where available, so that the assessment of a location is grounded in actual datasets.

#### Acceptance Criteria

1. THE Data_Provider SHALL supply the Survival_Datasets (water/ice deposits, candidate landing/base sites, steep slopes, dust-storm-prone regions, extreme-cold zones, mineral/resource hints, temperature) for use by the Survival_Report.
2. IF a remote source for a Survival_Dataset is unavailable or not configured, THEN THE Data_Provider SHALL supply that dataset from a Fallback_Dataset without rejecting.
3. THE Martian_Map SHALL keep the globe view uncluttered by using the Survival_Datasets as inputs to the Survival_Report rather than rendering them as raw overlays on the globe surface.

### Requirement 5: Curated Points-of-Interest Markers

**User Story:** As a presenter, I want clickable space-element markers on notable Mars sites, so that I can walk judges through a guided survival narrative by clicking recognizable icons.

#### Acceptance Criteria

1. WHEN the Martian_Map finishes loading, THE POI_System SHALL render one POI_Marker on the globe for each curated POI.
2. THE POI_System SHALL render each POI_Marker as a space-element icon (such as a rover, habitat, ice, hazard, or storm icon) determined by the POI's icon key.
3. WHEN the globe is rotated, THE POI_System SHALL keep each POI_Marker fixed to its surface location and SHALL allow the planet to occlude markers on the far side.
4. WHEN a user clicks a POI_Marker on the globe, THE POI_System SHALL select the corresponding POI.
5. WHEN a user selects a different POI or dismisses the current selection, THE POI_System SHALL deselect the previously selected POI, keeping at most one POI selected.
6. THE POI_System SHALL visually distinguish the currently selected POI_Marker from unselected markers.

### Requirement 6: Site Information Card and Sites List

**User Story:** As a judge, I want selecting a site to show its story and a location report in one card, and to browse sites from a list, so that I can explore Mars without hunting for markers.

#### Acceptance Criteria

1. THE Martian_Map SHALL display a Sites_List of the curated POIs, and WHEN a user selects an entry in the Sites_List, THE POI_System SHALL select the corresponding POI.
2. WHEN a POI is selected, THE Site_Card SHALL display that POI's title, subtitle, and descriptive content.
3. WHEN a POI is selected, THE Site_Card SHALL display the Survival_Report for that POI's location.
4. WHEN a user dismisses the Site_Card, THE Martian_Map SHALL hide the Site_Card and clear the active selection.
5. WHILE no POI is selected, THE Martian_Map SHALL keep the globe view unobstructed by the Site_Card.

### Requirement 7: Location Survival Report

**User Story:** As a judge, I want a survival report for a selected site, so that I can evaluate the survivability of that location.

#### Acceptance Criteria

1. WHEN a POI is selected, THE Survival_Report SHALL display the elevation at that location.
2. WHEN a POI is selected, THE Survival_Report SHALL display the nearest water-ice deposit and its distance from that location.
3. WHEN a POI is selected, THE Survival_Report SHALL display a Hazard_Rating derived from the hazard dataset values at that location.
4. WHEN a POI is selected, THE Survival_Report SHALL display the resource hints and temperature value applicable to that location.
5. IF a required data value for the location is unavailable, THEN THE Survival_Report SHALL display an explicit "data unavailable" indicator for that field and display the remaining available fields.
6. WHEN a user selects a new location while a Survival_Report is displayed, THE Survival_Report SHALL replace the displayed content with data for the new location.

### Requirement 8: Submission Deliverables

**User Story:** As a hackathon team member, I want the required NASA Space Apps submission artifacts committed to the repository, so that judges can review a complete, compliant project submission.

#### Acceptance Criteria

1. THE Martian_Map repository SHALL include the Submission_Deliverables in a committed `docs/` folder.
2. THE Data_Sources_Document SHALL list every NASA and USGS dataset and tool used by the Martian_Map, with a link for each entry.
3. THE Data_Sources_Document SHALL indicate, for each data path, whether it used real remote NASA or USGS data or a Fallback_Dataset.
4. THE AI_Tools_Disclosure SHALL state the AI tools used while producing the project.
5. THE Project_Summary SHALL express the project in one sentence of at most 150 characters.
6. THE Project_Description SHALL describe what the Martian_Map does, how it works, and what was built.
7. THE Demo_Script SHALL describe a guided curated-POI click-through narrative scoped to approximately 30 seconds.

## Deferred / Out of Scope (this revision)

The following were part of an earlier revision and are intentionally not required by the current UX. They may return as optional future work:

- Raw on-globe overlays for hazards/resources/climate with per-layer show/hide toggles in the UI. The current UX uses these datasets only as Survival_Report inputs (Requirement 4.3) to keep the globe uncluttered.
- Click-anywhere-on-the-surface survival report. The current UX scopes the Survival_Report to curated POI selections (Requirement 7); arbitrary-surface clicks dismiss the current selection.
- Live orbiter/moon tracking and day/night terminator lighting (seen in reference viewers); not implemented in this revision.
