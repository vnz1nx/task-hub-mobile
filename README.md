# TaskHub Mobile

![Preview de task-hub-mobile](./docs/preview.png)

| Modo Caverna — Cronômetro de Foco | Projetos e Organização Offline |
| :---: | :---: |
| ![Modo Caverna — Cronômetro de Foco](./docs/preview-2.png) | ![Projetos e Organização Offline](./docs/preview-3.png) |


Aplicativo Android **offline-first** de tarefas, projetos, calendário e **Modo Caverna** para blocos de foco, complementar ao [TaskHub Desktop](https://github.com/vnz1nx/task-hub-desktop).

## O que é

O **TaskHub Mobile** é um app Android híbrido construído com **React 19 + TypeScript + Capacitor 7**, feito para carregar sua rotina de tarefas, projetos, notas e cronômetro de estudos no bolso sem depender de servidor em nuvem ou conexão constante.

## Qual necessidade atende

Manter consistência entre o planejamento feito no computador e a execução ao longo do dia (especialmente em blocos de estudo fora de casa) exige um app que abra instantaneamente sem internet, dispare notificações locais confiáveis e ofereça um cronômetro dedicado ao ritual de foco. O **TaskHub Mobile** resolve isso com armazenamento local em snapshot JSON, notificações nativas Android e sincronização direta com o desktop.

## O que oferece

- **Tarefas e subtarefas offline-first (`QuickAddSheet`, `TaskDetailModal`):** criação rápida, conclusão com resposta tátil (*Haptics*), adiamento (*snooze*), prioridade, recorrência e busca instantânea.
- **Projetos e Calendário (`ProjectsView`, `CalendarView`):** organização por projetos com cores, notas e visão por data.
- **Modo Caverna (`CaveModeView`):** temporizador de estudo com presets prontos (`Bloco Sagrado 75m`, `Ajuste Manhã 50m`, `Bônus Almoço 25m`, `Sáb / Dom 90m`), ajuste de minutos em tempo real, pausa/retomada, checklist de ritual e notificação ao concluir.
- **Notificações locais nativas (`@capacitor/local-notifications`):** lembretes agendados direto no Android sem precisar de push externo.
- **Importação, exportação e sincronização com o Desktop:** backup/restauração em JSON nas configurações e scripts auxiliares (`scripts/export-seed.py` e `scripts/sync-android.py`).

## Como usar

### Requisitos
- **Node.js 20+** e **npm**
- Para gerar o APK Android: **JDK 17+** e **Android SDK** configurados
- Opcional: **Python 3** e **ADB** para sincronização via cabo com o desktop

### Rodar no navegador (desenvolvimento web)
```bash
# 1. Clonar o repositório
git clone https://github.com/vnz1nx/task-hub-mobile.git
cd task-hub-mobile

# 2. Instalar dependências
npm install

# 3. Iniciar preview local
npm run dev
```

### Compilar e gerar APK Android (Debug)
```bash
# Validar tipos TypeScript
npm run typecheck

# Build web + sincronização com o projeto Android (Capacitor)
npm run cap:sync

# Gerar APK de debug em android/app/build/outputs/apk/debug/
npm run apk:debug
```

### Stack principal
- **Mobile & UI:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Camada Nativa Android:** Capacitor 7 (`@capacitor/android`, `local-notifications`, `haptics`, `status-bar`, `app`)

## Decisões Técnicas & Aprendizados

- **Mesma base React + TypeScript empacotada com Capacitor 7:** reaproveitar os modelos de domínio do `task-hub-desktop` garantiu paridade de schema entre desktop e Android sem duplicar lógica em Java/Kotlin nativo.
- **Snapshot único offline-first (`src/services/storage.ts`):** ler e gravar um snapshot estruturado facilita backup/restauração em JSON e sincronização bidirecional via ADB com o desktop.
- **Notificações nativas locais + Haptics:** usar `@capacitor/local-notifications` entrega alarmes confiáveis do Modo Caverna mesmo em modo avião.

---

## Propriedade Intelectual e Direitos Autorais

**Copyright © 2026 Marcos Vinicius Goncalves Piedade (vnz1nxz). Todos os direitos reservados.**

Todo o código-fonte, arquitetura, design, interface e ativos originais deste projeto são de propriedade intelectual exclusiva de **Marcos Vinicius Goncalves Piedade (vnz1nxz)**. É proibida a cópia, redistribuição, modificação ou uso comercial/não comercial por terceiros sem autorização prévia e por escrito do titular. Consulte o arquivo [LICENSE](./LICENSE) para os termos completos.
