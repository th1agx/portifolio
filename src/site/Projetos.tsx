'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { projetosDe } from '@/content/projetos'
import { useIdiomaAtual, useTextos } from '@/content/idioma'
import s from './site.module.css'
import { agendar, aguardar } from './fila'
import { trilhaTela } from '@/cena/trilhaTela'

gsap.registerPlugin(ScrollTrigger)

// Trabalho: o mundo em profundidade (src/cena/Obras.tsx). A seção é alta e a cena fica
// presa à tela; a rolagem vira a posição da câmera no caminho entre as capas. No pé da tela, uma legenda de
// filme diz o projeto da vez em uma linha; clicar nela (ou na capa) abre o projeto com a explicação e os links.

const Obras = dynamic(() => import('@/cena/Obras'), { ssr: false })

const seta = (
  <svg viewBox="0 0 12 12" aria-hidden>
    <path d="M3 9 9 3M4 3h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
)

export function Projetos() {
  const t = useTextos()
  const projetos = projetosDe(useIdiomaAtual())
  const raiz = useRef<HTMLElement>(null)
  const progresso = useRef(0)
  const entrada = useRef(0)
  const junta = useRef(0)
  const [ativo, setAtivo] = useState(-1)
  const [aberto, setAberto] = useState(-1)
  const [saindo, setSaindo] = useState(false)
  // a cena 3D só monta quando o visitante chega perto (ou o navegador fica ocioso), para o custo de compilar os
  // shaders e subir as texturas não cair no carregamento da página
  const [montar, setMontar] = useState(false)
  const fechar = useRef<HTMLButtonElement>(null)
  const voltarPara = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const el = raiz.current
    if (!el) return
    // a altura do bloco preso (100lvh: no iPhone, a altura com a barra do navegador recolhida). Todas as contas abaixo usam ela, e não a
    // altura visível (innerHeight): é com ela que o navegador decide quando o bloco solta. Com innerHeight (85 px menor no iPhone com a
    // barra à mostra) a cena subia antes de a câmera terminar a virada, e a linha que o "Até aqui" continua saía partida
    const preso = el.querySelector<HTMLElement>('[data-obras-preso]')!
    // a chegada: o vale embaixo ergue os olhos para o céu (src/cena/lua.ts) e os projetos já estão lá em cima,
    // descendo para o quadro conforme a câmera sobe; o céu deste mundo só cobre o do vale no fim
    const cena = el.querySelector<HTMLElement>('[data-obras-cena]')!
    const vinheta = el.querySelector<HTMLElement>('[data-obras-vinheta]')
    const legenda = el.querySelector<HTMLElement>('[data-obras-painel]')
    const p0 = (k: number) => Math.max(0, 1 - k * 4).toFixed(3)
    const chegar = (p: number) => {
      entrada.current = p
      // a cena só se mostra quando a câmera do vale já olha para o céu; dentro dela, primeiro as partículas e
      // depois as imagens (src/cena/Obras.tsx)
      cena.style.opacity = Math.min(1, Math.max(0, (p - 0.3) / 0.08)).toFixed(3)
      if (vinheta) vinheta.style.opacity = Math.max(0, (p - 0.6) / 0.4).toFixed(3)
      // a legenda só entra quando a câmera terminou de subir
      if (legenda) {
        legenda.style.opacity = Math.max(0, (p - 0.88) / 0.12).toFixed(3)
        legenda.style.visibility = p > 0.88 ? 'visible' : 'hidden'
      }
    }
    chegar(0)
    // a saída: nada de apagar a luz. No último trecho, ainda presa, a câmera vira e olha o caminho percorrido,
    // com a trilha de luz acendendo por ele, e sobe até ver tudo de cima: o caminho vira a linha em pé que
    // continua como a trilha do "Até aqui" (Trajetoria)
    // Tudo medido a cada quadro pela posição real da seção (e não por posições guardadas no último refresh, que no iPhone ficam velhas
    // quando a barra do navegador aparece ou some)
    const prende = (x: number) => Math.min(1, Math.max(0, x))
    let antes = ''
    const medir = () => {
      const r = el.getBoundingClientRect()
      const H = preso.offsetHeight || innerHeight
      // o caminho das capas vai de quando o topo da seção chega ao topo da tela até a saída começar (2,8 telas antes do fim): antes ele ia
      // até o fim da seção, e a saída começava antes de a câmera chegar ao último projeto (a legenda do Portfólio nascia apagando)
      const corrida = Math.max(1, r.height - H * 2.8)
      const p = prende(-r.top / corrida)
      // a chegada: as primeiras 0,9 telas; no celular 1,8 (com o dedo, 0,9 tela passava num gesto só e a transição do vale era um salto)
      const c = prende(-r.top / (H * (innerWidth < 700 ? 1.8 : 0.9)))
      // a saída: de quando o fim da seção está a 2,8 telas até o bloco soltar
      const j = prende((H * 2.8 - r.bottom) / (H * 1.8))
      const chave = `${p.toFixed(5)}|${c.toFixed(4)}|${j.toFixed(5)}`
      if (chave === antes) return
      antes = chave
      progresso.current = p
      chegar(c)
      junta.current = j
      trilhaTela.junta = j
      if (legenda && j > 0) legenda.style.opacity = p0(j)
    }
    medir()
    gsap.ticker.add(medir)
    // entra na fila de montagem depois do retrato, do robô e do vale (src/site/fila.ts); se a tela chegar perto
    // antes disso, monta na hora. Pronto = shaders compilados e texturas na placa (Precompilar)
    const cancelar = agendar({
      nome: 'obras',
      ordem: 3,
      el,
      margem: '250% 0px',
      rodar: () => {
        setMontar(true)
        return aguardar('obras', 15000)
      },
    })
    return () => {
      cancelar()
      gsap.ticker.remove(medir)
    }
  }, [])

  const abrir = useCallback((i: number) => {
    const atual = document.activeElement as HTMLElement | null
    // trocar para o próximo projeto de dentro do aberto não muda para onde o foco volta ao fechar
    if (!atual?.closest('[role=dialog]')) voltarPara.current = atual
    setSaindo(false)
    setAberto(i)
  }, [])

  const fecharAgora = useCallback(() => {
    setSaindo(true)
    window.setTimeout(() => {
      setAberto(-1)
      setSaindo(false)
      voltarPara.current?.focus?.()
    }, 520)
  }, [])

  // aberto: a rolagem para, Esc fecha e o foco vai para o botão de fechar
  useEffect(() => {
    if (aberto < 0) return
    window.dispatchEvent(new Event('rolagem:parar'))
    document.documentElement.style.overflow = 'hidden'
    fechar.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fecharAgora()
    addEventListener('keydown', tecla)
    return () => {
      removeEventListener('keydown', tecla)
      document.documentElement.style.overflow = ''
      window.dispatchEvent(new Event('rolagem:seguir'))
    }
  }, [aberto, fecharAgora])

  const p = ativo >= 0 ? projetos[ativo] : null
  const q = aberto >= 0 ? projetos[aberto] : null

  return (
    <section ref={raiz} id="trabalho" className={s.obras} aria-labelledby="obras-titulo" data-tema="lima" data-sem-robo style={{ height: `${projetos.length * 120 + 340}svh` }}>
      <h2 id="obras-titulo" className="visually-hidden">
        {t.projetos.titulo}
      </h2>
      <div className={s.obrasPreso} data-obras-preso>
        {/* tudo o que está preso à tela aparece e some junto: nenhuma borda da caixa fica à vista */}
        <div className={s.obrasCena} data-obras-cena>
          {montar && <Obras progresso={progresso} entrada={entrada} junta={junta} ativo={setAtivo} abrir={abrir} />}
          <div className={s.obrasVinheta} data-obras-vinheta aria-hidden />
          <div className={s.obrasPainel} data-obras-painel aria-live="polite">
            {p && (
              <button key={p.id} type="button" className={s.obrasLegenda} onClick={() => abrir(ativo)}>
                <b>{p.nome}</b>
                <span>{p.frase}</span>
              </button>
            )}
          </div>
        </div>
      </div>
      {/* para quem não vê a cena: a lista dos projetos com os links */}
      <ul className="visually-hidden">
        {projetos.map((x) => (
          <li key={x.id}>
            {x.nome}: {x.frase}{' '}
            {x.links.map((l) => (
              <a key={l.href} href={l.href}>
                {l.rotulo}
              </a>
            ))}
          </li>
        ))}
      </ul>
      {q &&
        createPortal(
          <div
            key={q.id}
            className={s.obraAberta}
            role="dialog"
            aria-modal="true"
            aria-labelledby="obra-aberta-nome"
            data-saindo={saindo ? '1' : '0'}
            data-lenis-prevent
          >
            <button ref={fechar} type="button" className={s.obraFechar} onClick={fecharAgora}>
              <span>{t.projetos.fechar}</span>
              <svg viewBox="0 0 12 12" aria-hidden>
                <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <h3 id="obra-aberta-nome" className={s.obraAbertaNome}>
              <span>{q.nome}</span>
            </h3>
            <div className={s.obraAbertaTopo}>
              <div className={s.obraAbertaLado}>
                <p className={s.obraAbertaFrase}>{q.frase}</p>
                <div className={s.obraAbertaLinks}>
                  {q.links.map((l) => (
                    <a key={l.href} className={s.obraAbertaLink} href={l.href} target="_blank" rel="noopener noreferrer">
                      {l.rotulo}
                      {seta}
                    </a>
                  ))}
                </div>
              </div>
              {/* a imagem chega como na cena (matriz de pontos) e fica limpa com o mouse em cima */}
              <figure className={s.obraAbertaFigura}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={q.imagem.src} alt={q.imagem.alt} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={q.imagem.src} alt="" aria-hidden className={s.obraAbertaMatriz} />
              </figure>
            </div>
            <div className={s.obraAbertaSobre}>
              {q.sobre.map((t) => (
                <p key={t.slice(0, 24)}>{t}</p>
              ))}
            </div>
            <ul className={s.obraAbertaPilha} aria-label={`${t.projetos.feitoCom} ${q.pilha.join(', ')}`}>
              {q.pilha.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <button type="button" className={s.obraProxima} onClick={() => abrir((aberto + 1) % projetos.length)}>
              <span>{t.projetos.proximo}</span>
              <b>{projetos[(aberto + 1) % projetos.length]!.nome}</b>
            </button>
          </div>,
          document.body,
        )}
    </section>
  )
}
