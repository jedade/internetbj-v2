# Django Models

This document describes the Django models used across the project, their relationships, expected data shapes, and display conventions. It consolidates and expands details previously embedded in the README.

## Apps Overview
- `metricapi`: core domain models for metrics, values, categories, menus, and user profile.
- `mesureapi`: measurement/test models used to capture external checks and scan results.

## Core Domain Models (metricapi)

### Category
- Purpose: groups related metrics.
- Fields:
  - `created_by`: `User` who created the category.
  - `name`: name of the category.
  - `parent`: optional parent `Category` to form a hierarchy.
- Location: `metricapi/models.py`.

### Metric
- Purpose: defines the schema and display semantics for a metric.
- Key fields:
  - `name`: human-friendly title.
  - `slug`: unique identifier, human-readable.
  - `comment`: optional description.
  - `metric_type`: one of `metricapi/constants.METRIC_TYPES` (see Data Types below).
  - `min_frequency`: one of `metricapi/constants.FREQUENCIES` indicating minimum expected cadence.
  - `category`: foreign key to `Category`.
  - `structure`: JSON schema used when `metric_type` is `Object` (defines table columns/attributes).
  - `visibility`: one of `metricapi/constants.VISIBILITY` controlling exposure.
- Location: `metricapi/models.py`.

### MetricValue
- Purpose: stores a value for a given `Metric` at a specific time/frequency.
- Key fields:
  - `metric`: foreign key to `Metric`.
  - `data`: JSON payload; shape depends on the `Metric.metric_type`.
  - `frequency`: one of `metricapi/constants.FREQUENCIES` capturing cadence used.
  - `frequency_value`: absolute `DateTime` marking the period the value applies to.
  - `created_by`: `User` who created the value.
- Location: `metricapi/models.py`.

### Menu
- Purpose: configurable navigation menu items for the frontend.
- Fields:
  - `title`, `url`, `widget_uuid`, `order`, `parent`, `is_active`.
- Location: `metricapi/models.py`.

### UserProfile
- Purpose: extension point to add profile metadata to the built-in User.
- Fields:
  - `user`: one-to-one relationship to `settings.AUTH_USER_MODEL`.
- Location: `metricapi/models.py`.

## Measurement Models (mesureapi)

### UrlTest
- Purpose: records the result of a test performed against a URL/domain.
- Fields:
  - `id`: UUID primary key.
  - `url`: target string.
  - `results`: JSON payload with test outcome.
  - `created_at`: timestamp.
  - `state`: one of `mesureapi.constants.STATE` (e.g., pending, done).
  - `type`: one of `mesureapi.constants.TEST_TYPE` (e.g., http observatory, atlas probe).
- Location: `mesureapi/models.py`.

## Frequency Model
- `Metric.min_frequency` sets the minimum expected cadence for values (day, month, year, etc.).
- `MetricValue.frequency` records the actual cadence used for that specific value.
- `MetricValue.frequency_value` is an absolute `DateTime` marking the period the value applies to.

## Metric Data Types
Each metric’s `data` field follows a type-specific shape defined in `metricapi/constants.py`. Below are supported types with storage shape and display guidance.

### Number
- Stored as:
```json
{"value": 1}
```
- Display: line chart when multiple values exist over time.

### Percentage
- Stored as:
```json
{"value": 10}
```
- Display: line chart when multiple values exist; treat as percent.

### Label
- Stored as:
```json
{"value": "lorem ipsum"}
```
- Display: table or textual widget.

### ListOfNumber
- Stored as:
```json
{"value": [1, 2]}
```
- Display: table.

### ListOfLabel
- Stored as:
```json
{"value": ["lorem ipsum", "dolor sit"]}
```
- Display: table for each distinct `frequency_value`.

### ListOfLabelAndBoolean
- Stored as:
```json
{"value": [{"label": "L1", "value": true}, {"label": "L2", "value": false}]}
```
- Display: table.

### ListOfLabelAndNumber
- Stored as:
```json
{"value": [{"label": "L1", "value": 1}, {"label": "L2", "value": 2}]}
```
- Display: table.

### ListOfLabelAndPercentage
- Stored as:
```json
{"value": [{"label": "Mobile", "value": 12}, {"label": "Fixed", "value": 88}]}
```
- Display: table; values treated as percents.

### ListOfLabelAndText
- Stored as:
```json
{"value": [{"label": "L1", "value": "B"}, {"label": "L2", "value": "A"}]}
```
- Display: table.

### Object
- Stored as:
```json
{"value": [{"attr1": 1, "attr2": "x"}]}
```
- Display: table; each object attribute maps to a column. Define attributes in `Metric.structure`.

### Image
- Stored as:
```json
{"value": [{"link": "https://example.com/img.png", "description": "lorem ipsum"}]}
```
- Display: image card or gallery.

## References
- Core models: `metricapi/models.py`
- Measurement models: `mesureapi/models.py`
- Types and frequencies: `metricapi/constants.py`