# TUTOR — Complete Product, Design & Technical Specification

> **Project:** Tutor  
> **Purpose:** A physics quiz and student-evaluation platform for one physics tutor and their students.  
> **Deployment target:** Vercel  
> **Database:** Firebase Firestore  
> **Authentication:** Firebase Authentication  
> **Backend access:** Firebase Admin SDK, server-side only

---

# 0. IMPORTANT: REPOSITORY CONTEXT AND WORKING RULES

Before writing or changing code, inspect the existing repository and understand its architecture.

Use this repository as the technical reference for how I want the backend and deployment structured:

**Reference repository:** https://github.com/DaV11Taa/mirabelle

I am a contributor to that repository. Study its actual implementation, not just its README. Pay particular attention to:

- `README.md`
- `AGENTS.md`
- `.env.example`
- `package.json`
- `firestore.rules`
- `vercel.json`
- `src/lib/server/`
- Authentication/session implementation.
- Firestore data-access patterns.
- Server Actions and validation.
- Deployment configuration.
- Testing structure.

The Mirabelle project uses a Next.js application deployed on Vercel, Firebase Authentication, Firestore accessed through the Firebase Admin SDK on the server, and server-managed sessions. Its Firestore rules deny direct browser reads and writes. Use this as the architectural reference for Tutor.

**Do not use Supabase or replace the Firebase/Firestore architecture with a different database.** Tutor should use Firebase Authentication and Firestore, following the same general security model as Mirabelle, adapted to Tutor's student accounts and admin functionality.

Do not blindly copy bakery-specific code, data models, Cloudinary integrations, translations, or UI components. Reuse only patterns that genuinely apply.

The repository may have newer Next.js conventions than your training data. Read the relevant Next.js documentation installed in `node_modules/next/dist/docs/` before implementing features. Follow the repository's `AGENTS.md` instructions.

### Working rules

1. First inspect the complete existing project structure, dependencies, conventions and relevant implementation files.
2. Do not overwrite or delete existing work without understanding its purpose.
3. Keep the project maintainable and organized.
4. Do not build a frontend-only mockup with fake users or fake database records.
5. Do not claim a feature, database, integration or deployment works until it has actually been implemented and tested.
6. Preserve every requirement in this document. If two requirements conflict, explain the conflict and propose a solution rather than silently dropping one.
7. Work in clear phases. Do not generate the entire application carelessly in one enormous pass.
8. Before making major architectural decisions, summarize the proposed approach and identify any essential missing credentials or decisions.
9. Do not commit secrets, credentials, service-account JSON or `.env.local` to GitHub.

---

# 1. PRODUCT OVERVIEW

We are building a web application called **Tutor**.

Tutor is a physics quiz and student-evaluation platform designed for a physics tutor and their students.

The main purpose is to give the tutor an efficient way to create physics quizzes, distribute them to students, evaluate their performance, and monitor their academic progress over time.

Students will have individual accounts and profiles where they can complete quizzes, track their activity, view statistics, and monitor their progress throughout different school years.

This must be a fully functional, production-ready web application, not just a frontend prototype.

There are two roles:

- **Student**
- **Admin**

There should be one designated admin account, configured securely.

---

# 2. DESIGN SYSTEM AND USER EXPERIENCE

Before implementing individual pages, establish a consistent design system.

I want Tutor to feel like a polished, modern educational platform rather than a generic school management dashboard.

### Design direction

- Modern, minimal, clean and sophisticated interface.
- Excellent typography and visual hierarchy.
- Carefully selected color palette.
- Smooth, restrained animations and transitions.
- Subtle hover effects and interactive elements.
- Proper spacing and consistent component design.
- Responsive layouts for desktop, tablets and mobile devices.
- Clear navigation and intuitive user experience.
- Well-designed cards, charts, modals, forms and buttons.
- Avoid excessive gradients, unnecessary glassmorphism and generic AI-generated dashboard aesthetics.

Use visual inspiration from GitHub, Codeforces, LeetCode and other well-designed programming and productivity platforms. These are references for individual interface elements and functionality, not websites to copy.

### Landing page

Do not make the landing page a plain login screen.

Create an actual landing page that introduces Tutor and gives the application a recognizable identity.

It should include:

- A visually interesting hero section with a strong headline and short description.
- A prominent login/sign-up call to action.
- An appealing physics-inspired visual element or illustration.
- A section explaining how Tutor works.
- A preview of the student dashboard, activity calendar and quiz interface.
- A section highlighting the platform's main features.
- A clean footer.

The landing page should immediately communicate that this is a platform for learning, practicing and measuring progress in physics.

Make it visually engaging without becoming cluttered. The design should feel intentional and complete, not like a collection of default component-library blocks.

After logging in, redirect users to the appropriate dashboard based on their role.

### Shared UI requirements

Create reusable components and consistent patterns for:

- Navigation and sidebars.
- Page headers.
- Cards and statistic panels.
- Buttons and form controls.
- Dialogs and confirmation dialogs.
- Toasts and notifications.
- Loading, empty, success and error states.
- Tables and filters.
- Charts and calendar interactions.

Do not leave buttons decorative or non-functional. Every visible control must have a real action or be clearly disabled.

---

# 3. AUTHENTICATION AND STUDENT ACCOUNTS

Students must be able to register and log into their accounts.

### Student registration fields

Sign-up requires:

- Email address.
- Name.
- Surname.
- Current grade.
- Password.
- Date of birth.
- Phone number.

Each registered student must have an individual account and profile.

All registration information must be saved persistently.

Use Firebase Authentication for identity and password management. Never store passwords as ordinary Firestore fields.

Implement proper validation, error handling, session management and secure logout.

### Profile creation

After successful registration:

1. Create the Firebase Authentication user.
2. Create the corresponding student profile in Firestore.
3. Assign the student role by default.
4. Save the required registration information.
5. Initialize any required profile and school-year data.

Handle partial failures safely. Avoid leaving an authenticated account without its corresponding profile.

### Authentication/session architecture

Follow the secure server-managed authentication pattern used by Mirabelle where appropriate:

- Firebase client authentication for sign-in/sign-up.
- Verify Firebase ID tokens on the server.
- Create secure, HTTP-only session cookies.
- Use appropriate `Secure`, `SameSite` and expiry settings.
- Verify the session on protected pages and server actions.
- Support logout and session revocation where appropriate.
- Protect against cross-origin/session abuse.
- Never trust a role or user ID supplied by the browser without server verification.

Students should be able to use their accounts from different devices.

### Student profile picture

Every student must have the same default, simple vector-style student avatar design.

Students must NOT be able to upload, change or customize their profile pictures.

Do not build photo-upload functionality for student avatars.

---

# 4. STUDENT PROFILE AND ACTIVITY CENTER

One of the most important parts of Tutor is the student activity center.

It should resemble the contribution calendars found on GitHub and Codeforces.

### Activity calendar

Create a full-year calendar consisting of small squares, with each square representing one day.

The calendar should cover the entire school year.

Whenever a student completes a quiz, that day should become active and turn green.

Activity intensity should determine the shade of green:

- No activity: transparent/inactive.
- Low activity: light green.
- Moderate activity: medium green.
- High activity: darker green.

The calendar should visually communicate how consistently a student has been practicing.

### Calendar interactions

Every active square must be hoverable and clickable/tappable.

When hovering over a day:

- Display a small tooltip showing the date.
- Display the number of activities completed that day.
- If there was no activity, show the text **"No activity"**.

Days without activity must be disabled and must not be clickable.

When a student clicks an active day, display that day's activity below the calendar.

This should work similarly to GitHub's contribution calendar.

### School-year switching

There must be a switch or selector that allows students to change the currently displayed school year.

For example:

- 2025–2026
- 2026–2027
- 2027–2028

When switching school years, the activity calendar and the statistics displayed on the profile must also change accordingly.

### Semester separation

The calendar must be visually divided into two semesters.

Use a vertical line, spacing or another subtle visual distinction to separate them.

### Summer vacation

Students generally do not have lessons with the tutor during summer.

Therefore, June 15 through August 31 should be displayed as inactive, gray or deactivated calendar squares.

These dates should be configurable from the admin panel.

The admin must be able to change the summer vacation period later.

### Activity details

Below the calendar, display the student's activity history.

By default, show the most recent activities.

Each activity should include:

- Quiz number.
- Date completed.
- Quiz topics.
- Quiz completion status.
- Score.
- Other relevant performance details.

When a user selects a particular day on the calendar, show the activities corresponding to that day instead of the default recent activity list.

---

# 5. AUTOMATIC SCHOOL-YEAR MANAGEMENT

Tutor must understand the Georgian school-year system.

Every year, on September 1, the application must automatically:

1. Detect that a new school year has started.
2. Create the new school-year calendar.
3. Increase the student's current grade by one.
4. Preserve all previous school-year data and statistics.

The application must not overwrite previous years' information.

Use reliable server-side date logic and a scheduled or idempotent mechanism where necessary. Do not rely only on the user opening the website on September 1.

Use the `Asia/Tbilisi` timezone for school-year decisions.

### Special case: 11th to 12th grade

In Georgia, 12th grade is optional.

When a student is moving from 11th to 12th grade, the application must not automatically assume that they are continuing.

Instead:

- When the student returns to the application after the new school year begins, ask whether they intend to continue into 12th grade.
- If they confirm, create a grade-transition request.
- Send a notification to the admin panel.
- The admin must review and confirm the request.
- Only after admin confirmation should the student's grade be updated to 12th grade.
- If the student does not intend to continue, their grade should not automatically be increased to 12th grade.

Make this system reliable and persistent.

---

# 6. PROFILE STATISTICS

Every student's profile must include an overall statistics section.

Use visual elements similar to LeetCode's statistics and performance displays.

Possible statistics include:

- Total quizzes completed.
- Total correct answers.
- Total incorrect answers.
- Average score.
- Best score.
- Total time spent solving quizzes.
- Activity frequency.
- Quiz completion history.

Use attractive charts, numerical indicators, progress bars and other appropriate visualizations.

Statistics must be calculated from actual database records. Do not display hardcoded or fabricated statistics.

**Important:** Statistics must be connected to the selected school year in the activity calendar.

When a student changes the selected school year, the statistics must update accordingly.

---

# 7. QUIZ DISCOVERY AND QUIZSET

Create a separate page where students can browse and discover quizzes created by the admin.

Think of this as a problemset, except it contains quizzes rather than individual programming problems.

### Grade-based visibility

Students must only see quizzes corresponding to their current grade.

For example:

- A 10th-grade student sees 10th-grade quizzes.
- They must not see 7th-, 8th-, 9th-, 11th- or 12th-grade quizzes.

This restriction must also be enforced on the backend, not just hidden in the frontend.

### Quiz organization

The structure must be:

**Grade → Topic → Subtopic → Quiz**

### Main topics

Create a topic-filtering system covering physics topics from 7th through 12th grade.

Examples include:

- Thermodynamics.
- Kinematics.
- Electricity.
- Statics.
- Optics.
- Other relevant physics topics from the Georgian school curriculum.

The topic list must support all grades.

### Subtopics

After selecting a main topic, display its corresponding subtopics.

For example, under Electricity:

- Electric potential.
- Capacitors.
- Electrical capacitance.
- Coulomb's law.
- Other relevant subtopics.

Each main topic must have its own appropriate subtopics.

Students must be able to select multiple subtopics when filtering quizzes.

The topic and subtopic system should be organized in Firestore so the admin can manage it.

### Quiz numbering

Quizzes should generally not have custom names.

They should be numbered, for example:

- Quiz N1
- Quiz N2
- Quiz N3
- Quiz N5
- Quiz N12
- Quiz N13
- Quiz N18

There may be gaps in numbering.

For example, a student might see quizzes 1, 5, 12, 13 and 18 because other quiz numbers are intended for different grades.

This is completely fine.

Do not force sequential numbering in the student's visible quiz list.

Quiz numbering and visibility must be managed correctly. Avoid assuming that a quiz number is globally unique across every grade unless the data model explicitly guarantees it.

### Quiz visual status

Students must be able to distinguish between:

- Quizzes they have not completed.
- Quizzes they are currently attempting.
- Quizzes they have completed.

Use visual distinctions such as checkmarks, green completed states, subtle colors or other appropriate indicators.

Take inspiration from Codeforces, LeetCode and similar platforms.

If a student is currently attempting a quiz and leaves it, display its remaining timer on the right side of the corresponding quiz card or row.

Make it visually distinguishable from other quizzes.

---

# 8. QUIZ DETAILS AND STARTING A QUIZ

When a student clicks on a quiz, open a modal or another suitable interface showing its details.

The details should include:

- Quiz name (automatically generated, such as Quiz N4).
- Duration.
- Main topics.
- Selected subtopics.
- Other relevant information.
- A prominent **Start Quiz** button.

The interface should be compact, clear and visually appealing.

### Quiz participation system

The quiz system is somewhat inspired by Codeforces virtual contests, but it is NOT an actual programming contest system.

Students can participate in a quiz whenever they want.

There is no fixed start time.

Completing quizzes affects their performance statistics and rating.

Do not invent a rating formula without defining it. If a rating system is implemented, make its calculation explicit, consistent and based on actual results.

---

# 9. QUIZ INTERFACE

When a student starts a quiz, open a dedicated quiz interface.

This can be a larger modal or a separate page. Choose whichever provides the best user experience.

### Main interface

The quiz interface must contain:

- Questions.
- Answer options or input fields.
- A countdown timer.
- Navigation between questions.
- A submit button.
- A clear indication of the student's progress through the quiz.

The timer should be visible on one side of the interface.

### Question types

Quizzes may contain different types of questions.

Support:

**1. Single selection**

The student chooses one correct answer from multiple options.

**2. Multiple selection**

The student can select multiple answers.

**3. Short paragraph / short answer**

The student solves a problem, potentially on paper, and enters the answer into an input field.

**4. Long paragraph**

The student can provide a longer written response.

Each question type must have an appropriate input interface.

### Timer

Every quiz has a duration determined by the admin.

The timer must count down continuously.

If the student accidentally exits the quiz or closes the browser, they must be able to return and continue the same attempt.

The remaining time must be preserved.

The timer must not reset when the student refreshes the page or returns later.

Use a server-authoritative deadline so students cannot manipulate the timer by changing their device clock.

### Submission

There must be a **Submit Quiz** button.

Students must also be able to finish a quiz before the timer reaches zero.

When they submit:

- Save all their answers.
- Evaluate the answers.
- Calculate their score.
- Save the attempt in Firestore.
- Mark the quiz as completed.
- Update their statistics and activity calendar.

For automatically gradable questions, calculate results immediately.

For longer written responses that require manual evaluation, clearly mark the relevant answers as pending review rather than inventing a grade.

Make submission idempotent so double-clicking or retrying a network request cannot create duplicate completed attempts.

### Results window

After submission, display a results window containing:

- Total score.
- Number of correct answers.
- Number of incorrect answers.
- Time spent.
- Other useful performance details.

Make the results interface visually appealing and easy to understand.

### Completed quizzes

Once a quiz has been completed, it becomes locked for that student.

Opening a completed quiz should display a preview of the previous attempt, including:

- Original questions.
- Correct answers, after submission.
- Student's submitted answers.
- Previous score.
- Other attempt details.

Students must NOT have an option to start that quiz again.

Only the admin can reset a student's completion status.

Resetting a quiz must NOT erase the student's historical attempt, previous answers or results.

Preserve the original history even after an admin reset.

An admin reset should change eligibility to attempt the quiz again while retaining all prior attempts for audit and statistics. Make the reset explicit and record who performed it and when.

---

# 10. ADMIN PANEL

There should be one designated admin account.

The admin account's email address will be specified through a secure environment variable.

The admin has access to a dedicated admin panel.

Students must never have access to admin functionality.

### Admin capabilities

The admin should be able to:

- Create quizzes.
- Edit quizzes.
- Delete or archive quizzes.
- Manage quiz questions and answers.
- Manage grades.
- Manage topics and subtopics.
- View registered students.
- Open individual student profiles.
- View student statistics and quiz history.
- Add private information to student profiles.
- Configure student schedules.
- Record when a student started studying with the tutor.
- Manage summer vacation dates.
- Review grade-transition requests.
- Reset students' quiz completion status.
- Review notifications and pending administrative tasks.

### Private student information

The admin must be able to store additional information about students that students themselves cannot see.

Examples:

- Student schedule.
- Time they started learning with the tutor.
- Other relevant administrative information.

This information must be stored separately from public student profile information and protected by server-side permissions.

### Admin notifications

Create a notification area in the admin panel.

It should display important events, such as:

- Students requesting a transition from 11th to 12th grade.
- Other relevant administrative requests.

---

# 11. QUIZ CREATION SYSTEM

The admin must have a prominent **+** button in one of the bottom corners of the interface.

Clicking it opens the quiz creation interface.

The creation experience should resemble Google Forms.

### Quiz creation layout

The admin should be able to create a quiz through a form.

On one side, provide quiz configuration:

- Quiz duration.
- Grade.
- Main topic.
- Subtopics.

When a grade is selected, display the topics belonging to that grade.

When a main topic is selected, display its corresponding subtopics.

The admin must be able to select multiple subtopics.

### Question creation

The main area should contain question creation containers.

The admin can:

1. Write a question.
2. Choose its answer type.
3. Configure its possible answers.
4. Specify the correct answer or answers.

After completing the first question, another question creation container should appear below it.

The admin can continue adding questions in this way.

### Answer configuration

For single-selection questions:

- Display answer options.
- Add a selection button alongside each answer.
- The selected answer is considered correct.

For multiple-selection questions:

- Allow the admin to select multiple correct options.

For short-answer questions:

- Display an input field where the admin provides the correct answer.
- Support multiple accepted answers where necessary.

For long-answer questions:

- Allow the admin to provide an expected answer or grading criteria.
- Support manual evaluation when an exact automatic comparison is unsuitable.

The system must save all questions, answer options, correct answers and grading configuration.

### Saving and publishing

When the admin finishes creating a quiz, they should be able to save and publish it.

The quiz must immediately become available to students who belong to its assigned grade.

All quiz information must be stored persistently in Firestore.

Editing a quiz after students have attempted it must not silently alter the historical version of their attempt. Use quiz versioning or immutable attempt snapshots so historical results remain accurate.

---

# 12. FIREBASE AUTHENTICATION, FIRESTORE AND BACKEND ARCHITECTURE

This is a critical requirement.

Tutor must be a genuinely functional application with a persistent database and backend.

Do NOT create a frontend-only prototype with hardcoded users, fake authentication, localStorage-based accounts or simulated quiz results.

I want real user registration, real authentication, real Firestore records and actual functionality.

### Required technology

Follow the architecture used in the Mirabelle repository:

- Next.js with TypeScript.
- Firebase Authentication for user identity.
- Cloud Firestore as the persistent database.
- Firebase Admin SDK for trusted server-side database access.
- Server-managed HTTP-only session cookies.
- Vercel for hosting and deployment.
- GitHub for source control.

Use compatible stable versions and follow the actual conventions of the reference repository where appropriate.

### Firestore access model

Use the Firebase Admin SDK on the server for trusted Firestore operations.

The browser must not directly read or write protected application data.

Follow the Mirabelle security approach:

- Server-side data access.
- Server Actions or Route Handlers for mutations.
- Server-side authentication and authorization checks.
- Firestore security rules that deny direct client access where all application data is accessed through the server.

Do not expose Firebase Admin credentials to the browser.

### Suggested Firestore data organization

Design a clear, scalable document structure. The exact structure may be improved after inspecting the application requirements, but it should cover at least:

- `users` — student profile and role-related profile data.
- `studentsPrivate` — admin-only private student information.
- `schoolYears` — school-year records and configuration.
- `topics` — main physics topics.
- `subtopics` — subtopics linked to main topics and grades.
- `quizzes` — quiz metadata and publication state.
- `quizVersions` or equivalent — immutable quiz versions.
- `quizAttempts` — individual student attempts and their status.
- `quizAnswers` or embedded answer data — answers submitted by students.
- `studentActivity` or equivalent — dated activity records.
- `gradeTransitionRequests` — requests to move from 11th to 12th grade.
- `adminNotifications` — administrative notifications.
- `appSettings` — summer vacation dates and other global settings.
- `adminAuditLogs` — sensitive admin actions such as resets and grade changes.

Use references, subcollections or embedded documents where appropriate. Avoid excessive duplication, oversized documents and unbounded arrays.

Document the data model and important relationships in the project documentation.

### Authentication and authorization

Use Firebase Authentication.

When someone registers:

- Create their authentication account.
- Create their corresponding student profile in Firestore.
- Assign the student role by default.

There must be one designated admin account.

The admin email should be configured using a server-side environment variable such as `ADMIN_EMAIL`.

Do not allow users to assign themselves the admin role.

Admin privileges must be verified server-side. Do not trust a role value submitted by the browser.

Use a secure allowlist or an equivalent trusted admin-provisioning process. Ensure only the designated account can receive admin privileges unless the project explicitly supports additional admins later.

### Data security

Students must:

- Access their own profile.
- Access their own activity.
- Access their own quiz attempts and results.
- See quizzes belonging to their grade.
- Never access another student's private information.
- Never access admin functionality.

The admin must have the appropriate permissions to manage the application.

Protect sensitive registration information, including date of birth and phone number.

Do not expose private information in public profile pages or API responses.

All sensitive server operations must verify the authenticated user's identity and role.

### Persistent quiz attempts

Quiz attempts must be saved in Firestore.

If a student exits a quiz:

- Their current attempt remains saved.
- Their answers are preserved.
- Their deadline is preserved.
- They can return and continue if time remains.

Use a server-side deadline to calculate remaining time.

### Grading

Implement reliable answer evaluation.

For short-answer questions, normalize answers appropriately before comparison, taking into account reasonable differences such as whitespace and capitalization.

For numerical physics answers, support an appropriate configurable tolerance where necessary.

Never expose correct answers to students before submission.

Perform authoritative grading on the server.

### Environment variables and secrets

Create an `.env.example` file with placeholder values and clear comments.

Use the variables required by the actual Firebase implementation, including:

- Firebase public web configuration needed by the client SDK.
- `FIREBASE_SERVICE_ACCOUNT` or the exact secure server credential mechanism used by Mirabelle.
- `ADMIN_EMAIL`.
- `NEXT_PUBLIC_SITE_URL` if needed for canonical URLs and authentication redirects.
- Any session or security secrets required by the implementation.

Never commit real credentials.

Do not expose service-account credentials, private keys or session secrets through `NEXT_PUBLIC_*` variables.

### Firestore rules

Create and document production Firestore security rules.

If the application follows Mirabelle's server-only Firestore model, deny direct browser reads and writes. The Firebase Admin SDK bypasses Firestore rules, so server-side authorization checks are mandatory and must be tested.

Do not assume that denying browser access automatically secures server actions. Every server operation must independently verify permissions.

### Database initialization and seed data

Provide reproducible scripts or documented setup steps for:

- Initializing required settings.
- Creating the initial admin account or allowlist entry.
- Creating initial grades/topics/subtopics if seed data is included.
- Setting default summer vacation dates.

Do not silently create an insecure admin account with a hardcoded password.

---

# 13. VERCEL DEPLOYMENT AND PUBLIC ACCESS

I want Tutor to be accessible through an actual public website link.

It must not only run locally on localhost.

### Deployment requirements

Deploy the Next.js application to Vercel.

Connect the GitHub repository to Vercel so that future changes pushed to the production branch can trigger deployments automatically.

Use the Vercel configuration patterns from Mirabelle where appropriate.

The reference repository uses the Frankfurt region (`fra1`) to keep server functions close to its Firestore database. Choose an appropriate Vercel region for Tutor based on the selected Firebase/Firestore database location, and document the choice.

### Production configuration

Configure the production Firebase project and authentication settings.

Make sure:

- Registration works on the deployed website.
- Login works.
- Logout works.
- Email verification and password recovery are configured appropriately.
- User accounts persist.
- Profiles are saved in Firestore.
- Quiz data persists.
- Quiz attempts persist.
- Admin functionality works.
- All authorization checks work in production.

Configure Firebase Authentication authorized domains and the required redirect/session settings for the Vercel domain.

### Vercel environment variables

Set the required environment variables in Vercel for the appropriate environments.

Do not put production service-account credentials into untrusted preview deployments.

Use separate Firebase projects or safe demo configuration for Preview deployments where appropriate, so preview builds cannot accidentally modify production student data.

Do not expose secrets in build logs.

### Final deployment

The finished application should have a public HTTPS URL.

Anyone with the appropriate account should be able to access the website through that URL.

A user registering through the deployed website must have their account permanently saved in the production Firebase Authentication project and corresponding profile saved in Firestore.

Do not claim that deployment or database setup is complete unless it has actually been performed and verified.

If credentials or account access are required from me, explain exactly what is needed and provide the necessary setup steps. Do not invent credentials or pretend to have configured services that you cannot access.

---

# 14. APPLICATION LOGIC AND DATA INTEGRITY

Pay special attention to the consistency of the application.

The following operations must be connected:

**Completing a quiz → Saving the attempt → Calculating the score → Updating statistics → Recording activity → Updating the calendar.**

These should not be disconnected frontend effects.

Use reliable backend operations and Firestore transactions or batched writes where appropriate.

Other important requirements:

- Prevent duplicate quiz submissions.
- Prevent students from accessing quizzes outside their grade.
- Prevent unauthorized grade changes.
- Preserve historical school-year information.
- Preserve quiz history after admin resets.
- Ensure a quiz can only be completed once unless the admin resets its completion status.
- Handle interrupted quiz attempts correctly.
- Handle application errors without corrupting saved data.
- Use Georgia's `Asia/Tbilisi` timezone for school-year date logic.
- Keep historical quiz versions available for reviewing old attempts.
- Record important admin actions in an audit log.
- Do not calculate statistics from untrusted client-submitted values.

For operations that update multiple related records, design for consistency and safe retries. Consider Firestore transaction limits and document size limits when choosing the data model.

---

# 15. DEVELOPMENT WORKFLOW AND IMPLEMENTATION EXPECTATIONS

Do not immediately start producing random components without understanding the complete application.

First, analyze the requirements and establish the architecture.

### Phase 1: Repository audit and planning

- Inspect the current repository.
- Read `AGENTS.md` and the relevant Next.js documentation.
- Understand the existing dependency versions and project conventions.
- Study Mirabelle's Firebase, Firestore, session, server-action and Vercel implementation.
- Identify which patterns can be reused and which are specific to Mirabelle.
- Establish the database architecture.
- Define the main user flows.
- Establish the design system.
- Plan the application structure.
- Identify technical ambiguities and risks.

Before major implementation, provide a concise architecture and implementation plan.

### Phase 2: Foundation

- Set up or adapt Next.js and TypeScript.
- Configure styling and the chosen UI component system.
- Configure Firebase Authentication.
- Configure Firestore and Firebase Admin SDK.
- Create the data model and initialization scripts.
- Implement secure sessions.
- Implement student/admin roles and permissions.
- Implement validation and error handling.

### Phase 3: Core application

- Build the landing page.
- Build student dashboards.
- Build student profiles.
- Implement the activity calendar.
- Implement statistics.
- Build quiz discovery.
- Build the quiz interface.
- Implement quiz creation.
- Build the admin panel.

### Phase 4: Integration

Connect all frontend components to the real backend.

Make sure every button, form, filter, modal, calendar interaction and administrative action actually works.

Avoid placeholder functionality.

### Phase 5: Testing

Test the application with separate student and admin accounts.

Verify:

- Registration.
- Login and logout.
- Session persistence.
- Database persistence.
- Student permissions.
- Admin permissions.
- Quiz creation.
- Quiz editing and versioning.
- Quiz completion.
- Quiz grading.
- Interrupted quiz recovery.
- Quiz history.
- Admin resets.
- Calendar activity.
- Statistics.
- School-year transitions.
- 11th-to-12th-grade confirmation.
- Admin notifications.
- Summer vacation configuration.
- Responsive layouts and accessibility.

Add automated unit, integration and end-to-end tests following the testing approach used in Mirabelle where appropriate.

Run linting, type checking, tests and a production build before deployment.

### Phase 6: Deployment

Deploy to Vercel.

Configure production environment variables and Firebase.

Test the actual production website rather than relying exclusively on localhost.

Document all manual setup steps and any credentials or access that I must provide.

---

# 16. FINAL EXPECTATIONS

The result should feel like a real, professionally designed educational platform.

Prioritize:

1. Functionality.
2. Reliability.
3. Good architecture.
4. Security.
5. Visual quality.
6. Responsive design.
7. Maintainability.

Do not sacrifice functionality for visual appearance.

Do not sacrifice design quality for functionality either.

I want both.

Do not remove, simplify or silently ignore any of the requirements above.

If something is technically ambiguous, identify the ambiguity and propose a sensible implementation before making major architectural decisions.

Do not fabricate successful integrations, database records or deployment status.

Keep the code organized, reusable and maintainable.

Document the setup process so the project can be developed locally and deployed again in the future.

**The ultimate goal is to build Tutor as an actual working product that a physics tutor and their students can use every day, with real accounts, persistent data, functional quizzes, meaningful statistics and a properly deployed website.**
