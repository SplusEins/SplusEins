// These constants are set during the build, see vite.config.ts

/* Names for the Impressum */
export const team = __TEAM__;
/* true on the staging server, which runs the same build as production */
export const staging = location.hostname === 'staging.spluseins.de';
/* git commit of this build */
export const version = __VERSION__;
