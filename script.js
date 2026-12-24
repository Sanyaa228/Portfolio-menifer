import * as THREE from "three";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const initThreeScene = () => {
  const host = $("#scene");
  if (!host) return;
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 7);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);
    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(1.12, 0.34, 220, 32, 2, 5),
      new THREE.MeshPhysicalMaterial({ color: 0xd629a8, metalness: 0.32, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 })
    );
    group.add(knot);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.72, 0.012, 8, 160),
      new THREE.MeshBasicMaterial({ color: 0x765c58, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = 1.08;
    group.add(ring);

    scene.add(new THREE.AmbientLight(0xffffff, 1.25));
    const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
    keyLight.position.set(3, 4, 5);
    scene.add(keyLight);
    const pinkLight = new THREE.PointLight(0xe63ab4, 18, 12);
    pinkLight.position.set(-3, -2, 3);
    scene.add(pinkLight);

    let pointerX = 0;
    let pointerY = 0;
    host.addEventListener("pointermove", (event) => {
      const bounds = host.getBoundingClientRect();
      pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.5;
      pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.5;
    });

    const resizeScene = () => {
      const width = Math.max(host.clientWidth, 1);
      const height = Math.max(host.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    new ResizeObserver(resizeScene).observe(host);

    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      group.rotation.y += (pointerX + Math.sin(elapsed * 0.35) * 0.12 - group.rotation.y) * 0.025;
      group.rotation.x += (pointerY + Math.cos(elapsed * 0.28) * 0.1 - group.rotation.x) * 0.025;
      knot.rotation.z = elapsed * 0.12;
      renderer.render(scene, camera);
    };
    animate();
  } catch (error) {
    console.error("Не удалось запустить 3D-сцену:", error);
    host.setAttribute("aria-label", "3D-сцена временно недоступна");
  }
};

const initMobileNavigation = () => {
  const button = $(".menu-toggle");
  const navigation = $("#main-navigation");
  if (!button || !navigation) return;
  const closeMenu = () => {
    navigation.classList.remove("open");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Открыть меню");
  };
  button.addEventListener("click", () => {
    const isOpen = navigation.classList.toggle("open");
    button.setAttribute("aria-expanded", String(isOpen));
    button.setAttribute("aria-label", isOpen ? "Закрыть меню" : "Открыть меню");
  });
  $$("a", navigation).forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
};

const initProjectFilters = () => {
  const buttons = $$(".filter-button");
  const cards = $$(".work-card[data-category]");
  if (!buttons.length || !cards.length) return;
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;
      buttons.forEach((item) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      cards.forEach((card) => {
        card.hidden = filter !== "all" && card.dataset.category !== filter;
      });
    });
  });
};

const initThemeToggle = () => {
  const button = $(".theme-toggle");
  if (!button) return;
  const applyTheme = (dark) => {
    document.body.classList.toggle("dark-theme", dark);
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
    const icon = $(".theme-icon", button);
    if (icon) icon.textContent = dark ? "☀" : "☾";
  };
  try {
    applyTheme(localStorage.getItem("portfolio-theme") === "dark");
  } catch (error) {
    console.warn("Не удалось прочитать сохранённую тему:", error);
    applyTheme(false);
  }
  button.addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark-theme");
    applyTheme(dark);
    try {
      localStorage.setItem("portfolio-theme", dark ? "dark" : "light");
    } catch (error) {
      console.warn("Не удалось сохранить тему:", error);
    }
  });
};

const initRevealAnimations = () => {
  const targets = $$(".about-grid, .work-card, .skill-card");
  if (!("IntersectionObserver" in window)) {
    targets.forEach((element) => element.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  targets.forEach((element) => {
    element.classList.add("reveal");
    observer.observe(element);
  });
};

const init = () => {
  initThreeScene();
  initMobileNavigation();
  initProjectFilters();
  initThemeToggle();
  initRevealAnimations();
};

init();
