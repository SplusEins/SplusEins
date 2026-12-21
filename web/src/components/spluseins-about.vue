<template>
  <v-dialog v-model="dialogOpen" width="500">
    <v-card title="SplusEins">
      <v-card-text class="pb-0">
        <p class="mb-4">
          Ein inoffizieller Stundenplan von Studenten für Studenten der
          Ostfalia.
        </p>
        <p class="mb-4">
          SplusEins entstand 2018 als Studierendenprojekt an der Ostfalia,
          damals für das alte Stundenplansystem Splus, daher auch der Name. Seit
          dem Sommersemester 2020 kommen die Pläne aus Sked. Betrieben wird
          SplusEins auf einem Server der Fakultät Informatik.
        </p>
        <p class="mb-4">
          Bei Fragen oder Problemen schreib uns gerne per Mail:
          team(at)spluseins(punkt)de.
        </p>
        <p class="mb-4">
          Der <a href="https://github.com/SplusEins/SplusEins">Code</a> ist
          öffentlich einsehbar. Falls du bei der Entwicklung helfen willst,
          schreib uns gerne per Mail oder einfach über GitHub.
        </p>
        <p class="mb-4">
          Gebaut mit <a href="https://vuejs.org">Vue</a>,
          <a href="https://vuetifyjs.com">Vuetify</a>, Icons von
          <a href="https://materialdesignicons.com/">Material Design Icons</a>
          und der Schriftart
          <a href="https://rsms.me/inter/">Inter</a>.<br />
          Alle Stundenpläne basieren auf den Inhalten von
          <a href="http://stundenplan.ostfalia.de/">stundenplan.ostfalia.de</a>
          und
          <a href="https://intranet-i.ostfalia.de/fips/stundenplan/"
            >intranet-i.ostfalia.de/fips/stundenplan/</a
          >. Die Mensapläne basieren auf den Inhalten von
          <a href="https://openmensa.org">OpenMensa</a>. Die Raumstandorte
          basieren auf Daten von
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>,
          verfügbar unter der Open Database Licence. Für Vollständigkeit wird
          keine Haftung übernommen.
        </p>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn
          :prepend-icon="mdiGithub"
          target="_blank"
          href="https://github.com/SplusEins/SplusEins"
          rel="noopener"
        >
          GitHub
        </v-btn>
        <v-btn color="primary" @click="dialogOpen = false"> Schließen </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { mdiGithub } from '@mdi/js';

/* v-model: whether the dialog is open */
const dialogOpen = defineModel<boolean>({ default: false });
</script>
