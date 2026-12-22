<template>
  <v-container>
    <v-row density="compact">
      <v-col cols="12" lg="7">
        <upcoming-lectures-card />
      </v-col>

      <v-col cols="12" lg="5">
        <v-row density="compact">
          <v-col cols="12">
            <mensa-card />
          </v-col>
          <v-col cols="12">
            <news-card
              title="Neuigkeiten"
              selector="campus"
              :count="5"
              href="https://www.ostfalia.de/hochschule/nachrichten"
              href-text="Mehr auf ostfalia.de"
            />
          </v-col>
          <v-col cols="12">
            <news-card
              title="Campus38 Magazin"
              selector="campus38"
              :count="3"
              href="https://campus38.de/"
              href-text="Mehr auf campus38.de"
            />
          </v-col>
        </v-row>
      </v-col>
    </v-row>
  </v-container>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useMensaStore } from '../stores/mensa';
import UpcomingLecturesCard from '../components/upcoming-lectures-card.vue';
import MensaCard from '../components/mensa-card.vue';
import NewsCard from '../components/news-card.vue';

const mensa = useMensaStore();

onMounted(() => mensa.load());
</script>
