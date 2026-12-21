# Requirements Document

## Introduction

This document specifies a modern, dark-mode, multi-sport training and activity log web application built with React, TypeScript, and Tailwind CSS, with Progressive Web App (PWA) support. The first release works fully offline for a single user, storing all data locally in the browser via IndexedDB (through Dexie.js). The data model and data access layer are designed so a backend (such as Supabase or Firebase) can later be connected to support multiple users, shared calendar events, shareable goals, and shared workout sessions where each participant logs their own results.

The application covers five functional areas: a dashboard with a weekly planner, a calendar with planning and goal-setting, a detailed strength-training module, a detailed running module, a simplified module for football/tennis/other sports, and a statistics and data-management area.

A core architectural constraint drives every data requirement: all persisted records carry ownership attributes (`userId`, `userName`, defaulting to `local-user`), and all data access flows through repository interfaces that isolate the user interface from the storage mechanism. This keeps the local-first release shippable while making a future multi-user backend a non-breaking extension.

## Glossary

- **App**: The multi-sport training and activity log web application described in this document.
- **Activity Record**: A completed, logged activity of any sport type (strength, running, football, tennis, or other).
- **Strength Session**: An Activity Record for weight training, containing one or more exercises, each with one or more sets.
- **Set**: A single logged effort within a strength exercise, recording weight in kilograms and repetition count.
- **Running Session**: An Activity Record for running, recording distance, duration, RPE, and run type.
- **Simple Session**: An Activity Record for football, tennis, or a custom sport, recording sport, nature, duration, RPE, and an optional note.
- **RPE**: Rate of Perceived Exertion, an integer from 1 to 10.
- **Session RPE Load**: A single training-load metric computed as duration in minutes multiplied by RPE.
- **Average Pace**: Running pace expressed as minutes per kilometre, computed from duration and distance.
- **Run Type**: The classification of a running session; one of base, tempo, or interval.
- **Planned Session**: A future workout scheduled on the calendar, optionally containing a planned exercise list for strength training.
- **Calendar Goal**: A user-defined goal or milestone placed on the calendar with a title, description or target value, target date, sport, visibility, participant list, and status.
- **Weekly Goal**: A per-sport target count of sessions the user intends to complete within an ISO week (for example, 3 strength, 2 running).
- **Shared Workout Session**: A planned or active session associated with multiple participants, where each participant logs their own sets, weights, or results against a shared exercise list.
- **Participant**: A user referenced on a Planned Session, Calendar Goal, or Shared Workout Session via a user identifier and display name.
- **Visibility**: A Calendar Goal attribute that is either Private or Shared.
- **Status**: A Calendar Goal attribute that is either In Progress or Completed.
- **Repository**: A data access interface that mediates all reads and writes between the App and the storage backend.
- **Workout Template**: A reusable, named strength-training plan (for example, Push, Pull, Legs) defining a default list of exercises.
- **Rest Timer**: A countdown timer used between sets during a Strength Session.
- **ISO Week**: A week beginning on Monday, following ISO 8601.
- **Local User**: The default owner identity (`userId` = `local-user`) assigned to records in the single-user release.

## Requirements

### Requirement 1: Application shell, theme, and PWA support

**User Story:** As a user, I want a modern dark-mode web app that installs and works offline, so that I can log activities anywhere without a network connection.

#### Acceptance Criteria

1. THE App SHALL render its user interface using a dark-mode visual theme by default.
2. THE App SHALL expose a web app manifest and a service worker so that the App is installable as a Progressive Web App.
3. WHEN the device has no network connection, THE App SHALL load and allow the user to view and record activities using locally stored data.
4. THE App SHALL build its user interface with React, TypeScript, and Tailwind CSS.

### Requirement 2: Ownership-tagged data model

**User Story:** As a developer, I want every record to carry ownership attributes, so that the single-user release can later support multiple users without a data migration.

#### Acceptance Criteria

1. THE App SHALL store on every Activity Record, Planned Session, Calendar Goal, Weekly Goal, Workout Template, and Shared Workout Session a `userId` field and a `userName` field.
2. WHEN a record is created without an explicit owner, THE App SHALL set its `userId` to `local-user` and its `userName` to the Local User display name.
3. THE App SHALL assign every persisted record a unique identifier at creation time.

### Requirement 3: Repository-based data access layer

**User Story:** As a developer, I want all storage access to flow through repository interfaces, so that the user interface is decoupled from IndexedDB and a backend can be substituted later.

#### Acceptance Criteria

1. THE App SHALL define the repository interfaces `IActivityRepository`, `IPlannedSessionRepository`, and `IGoalRepository`.
2. THE App SHALL provide IndexedDB-backed implementations of each repository interface using Dexie.js.
3. THE App SHALL perform all reads and writes of persisted records through a repository interface rather than accessing the storage layer directly from user-interface components.
4. WHERE a future backend is connected, THE App SHALL allow substituting an alternative repository implementation without changing user-interface components.

### Requirement 4: Dashboard weekly planner

**User Story:** As a user, I want to set weekly per-sport session targets and see my progress, so that I can keep my training on track.

#### Acceptance Criteria

1. THE App SHALL allow the user to set a Weekly Goal target count per sport for the current ISO Week.
2. WHILE an ISO Week is displayed, THE App SHALL count the completed Activity Records per sport within that week and display completed versus target counts.
3. WHEN the completed count for a sport reaches its Weekly Goal target, THE App SHALL mark that sport's weekly target as met.
4. THE App SHALL display, per sport, the number of remaining sessions needed to meet the Weekly Goal target.
5. IF the completed count for a sport exceeds its Weekly Goal target, THEN THE App SHALL report the remaining sessions needed as zero.

### Requirement 5: Dashboard upcoming goals and weekly summary

**User Story:** As a user, I want to see upcoming milestones and a weekly summary on the dashboard, so that I understand my current training status at a glance.

#### Acceptance Criteria

1. THE App SHALL display upcoming Calendar Goals ordered by target date, each showing its countdown in remaining days and its Status.
2. WHEN a Calendar Goal's target date is in the future, THE App SHALL display the remaining days as the whole-day difference between the target date and the current date.
3. IF a Calendar Goal's target date has passed and its Status is not Completed, THEN THE App SHALL indicate that the goal is overdue.
4. THE App SHALL display a weekly summary for the current ISO Week showing total sport hours, total distance run in kilometres, total completed session count, and total Session RPE Load.

### Requirement 6: Calendar with completed, planned, and goal items

**User Story:** As a user, I want a calendar that shows past workouts, planned workouts, and goals, so that I can see my whole training picture in one place.

#### Acceptance Criteria

1. THE App SHALL provide a monthly calendar view and a weekly calendar view in which each week begins on Monday.
2. THE App SHALL display on the calendar the completed Activity Records, the Planned Sessions, and the Calendar Goals that fall on each date.
3. THE App SHALL visually distinguish completed Activity Records, Planned Sessions, and Calendar Goals from one another.
4. THE App SHALL visually distinguish Shared Calendar Goals from Private Calendar Goals.

### Requirement 7: Calendar goals and milestones

**User Story:** As a user, I want to define goals on the calendar with visibility and participants, so that I can set private or shared milestones.

#### Acceptance Criteria

1. THE App SHALL allow the user to create a Calendar Goal with a title, a description or target value, a target date, a sport, a Visibility, a participant list, and a Status.
2. WHEN a Calendar Goal is created without an explicit Status, THE App SHALL set its Status to In Progress.
3. THE App SHALL allow the user to change a Calendar Goal's Status to Completed.
4. WHERE a Calendar Goal's Visibility is Shared, THE App SHALL display the participants who can view or take part in the goal.
5. THE App SHALL allow the user to edit and delete a Calendar Goal.

### Requirement 8: Planned sessions

**User Story:** As a user, I want to schedule future workouts with details and participants, so that I can plan my training ahead.

#### Acceptance Criteria

1. THE App SHALL allow the user to create a Planned Session with a date, a time, a sport, and a participant list.
2. WHERE a Planned Session's sport is strength training, THE App SHALL allow the user to attach a planned exercise list with a planned set count and repetition count per exercise.
3. THE App SHALL allow the user to edit and delete a Planned Session.
4. THE App SHALL display Planned Sessions on the calendar on their scheduled date.

### Requirement 9: Starting a workout from the calendar

**User Story:** As a user, I want to start a planned workout with one action, so that the planned exercises load straight into the logger.

#### Acceptance Criteria

1. WHEN the user starts a Planned Session from the calendar, THE App SHALL open the activity logger pre-populated from the Planned Session's details.
2. WHERE the started Planned Session has a planned exercise list, THE App SHALL load each planned exercise with its planned set and repetition counts into the logger.
3. WHERE the started Planned Session has more than one Participant, THE App SHALL present a logging view in which each Participant's results can be recorded alongside the others.
4. WHEN a workout started from a Planned Session is saved, THE App SHALL persist it as a completed Activity Record owned by the recording user.

### Requirement 10: Strength-training module

**User Story:** As a strength trainee, I want to manage templates and record sets with guidance, so that I can train efficiently and track progression.

#### Acceptance Criteria

1. THE App SHALL allow the user to create, edit, and delete Workout Templates, each defining a named list of exercises.
2. WHILE recording a Strength Session, THE App SHALL allow the user to add, for each exercise, one or more Sets capturing weight in kilograms and repetition count.
3. WHILE recording a Strength Session, THE App SHALL display, for each exercise, the best Set from the user's most recent previous Strength Session containing that exercise.
4. THE App SHALL provide a Rest Timer that counts down a configurable rest interval between Sets.
5. WHEN the Rest Timer reaches zero, THE App SHALL signal that the rest interval has elapsed.
6. WHEN a Strength Session is saved, THE App SHALL persist it as an Activity Record with its exercises and Sets.

### Requirement 11: Running module

**User Story:** As a runner, I want to log runs with automatic pace calculation, so that I can track distance, effort, and pace over time.

#### Acceptance Criteria

1. THE App SHALL allow the user to record a Running Session with distance in kilometres, duration in hours, minutes, and seconds, date, RPE, and Run Type.
2. WHEN a Running Session's distance and duration are provided, THE App SHALL compute the Average Pace in minutes per kilometre.
3. IF a Running Session's distance is zero, THEN THE App SHALL NOT compute an Average Pace and SHALL indicate that pace is unavailable.
4. WHEN a Running Session is saved, THE App SHALL persist it as an Activity Record.

### Requirement 12: Simplified sports module

**User Story:** As a multi-sport athlete, I want quick logging for football, tennis, and custom sports, so that I can capture sessions with minimal input.

#### Acceptance Criteria

1. THE App SHALL provide Football and Tennis as pre-defined sports and SHALL allow the user to add custom sports.
2. THE App SHALL allow the user to record a Simple Session capturing sport, nature (Training or Match), duration in minutes, RPE, and an optional note.
3. WHEN a Simple Session is saved, THE App SHALL persist it as an Activity Record.

### Requirement 13: Session RPE load metric

**User Story:** As a user, I want a single training-load figure per session, so that I can compare effort across different sports.

#### Acceptance Criteria

1. THE App SHALL compute the Session RPE Load for an Activity Record as its duration in minutes multiplied by its RPE.
2. WHERE an Activity Record has no recorded RPE, THE App SHALL treat its Session RPE Load as zero.

### Requirement 14: Statistics and charts

**User Story:** As a user, I want charts of my training data, so that I can see trends in load, running, and strength progression.

#### Acceptance Criteria

1. THE App SHALL render charts of weekly Session RPE Load broken down per sport.
2. THE App SHALL render charts of running volume in kilometres and Average Pace over time.
3. THE App SHALL render a chart of the maximum logged weight over time for a user-selected exercise.
4. THE App SHALL render charts using the Recharts library.

### Requirement 15: Data export and import

**User Story:** As a user, I want to export and import my data, so that I can back it up and move it between devices.

#### Acceptance Criteria

1. THE App SHALL export all stored records as a single JSON document from the Settings area.
2. WHEN the user imports a JSON document previously exported by the App, THE App SHALL restore the records it contains into local storage.
3. THE App SHALL export Activity Records as a CSV document from the Settings area.
4. IF an imported JSON document is malformed or not in the App's export format, THEN THE App SHALL reject the import and report the error without altering existing stored records.
