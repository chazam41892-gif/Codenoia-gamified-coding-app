import React, { useMemo, useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'

// Custom hook for local storage
function useLocalStorage(key, initialValue) {
  const [storedValue, setStoredValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      return initialValue;
    }
  });

  const setValue = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };

  return [storedValue, setValue];
}

import { motion } from 'framer-motion'
import { Brain, Flame, Trophy, Lock, Sparkles, Terminal, Users, Mic, GitBranch, Wand2, ShieldCheck, Bug, Gamepad2, Rocket, HelpCircle, Unlock, Zap, Map, Skull, Heart, Shield, BookOpen } from 'lucide-react'
import Editor from '@monaco-editor/react'
import OpenAI from 'openai'
import './styles.css'

const languages = ['All', 'JavaScript', 'Python', 'TypeScript', 'HTML/CSS', 'SQL', 'React', 'Node.js', 'Rust', 'Go', 'Java', 'C#', 'Kotlin', 'Swift', 'Solidity', 'PHP', 'Ruby', 'C++', 'Bash']

import { levels } from './data/levels.js'

const brainStages = [
  { name: 'Spark Brain', min: 0, icon: '✨🧠', desc: 'First light of logic. Learner is waking up the forge.' },
  { name: 'Glow Brain', min: 100, icon: '💡🧠', desc: 'Patterns begin connecting. Concepts are sticking.' },
  { name: 'Lightning Brain', min: 300, icon: '⚡🧠', desc: 'Debug reflexes sharpen. Momentum becomes visible.' },
  { name: 'Tree-of-Code Brain', min: 700, icon: '🌳🧠', desc: 'Languages branch into a real developer skill tree.' },
  { name: 'Cosmic Architect Brain', min: 1500, icon: '🌌🧠', desc: 'The learner can design, build, debug, and ship.' }
]

const systems = [
  ['Attempt Before Hint', HelpCircle, 'Hints unlock only after real attempts.'],
  ['Momentum Combos', Flame, 'Reward flow instead of punishing missed days.'],
  ['Boss Battles', Bug, 'Multi-step challenges like Bug Hydra or Ownership Trial.'],
  ['Build Real Stuff', Rocket, 'Tiny deployable projects appear early.'],
  ['HaChazal Personality', Wand2, 'Coach, challenger, hype-man, and guide.'],
  ['Voice Coach Mode', Mic, 'Later voice/body-double coding sessions.'],
  ['Skill Trees', GitBranch, 'Paths like Frontend Mage and AI Summoner.'],
  ['Cosmetic Unlocks', Sparkles, 'Themes, auras, skins, terminal effects.'],
  ['I’m Stuck Button', ShieldCheck, 'Breaks overwhelm into one next move.'],
  ['Live Sandbox', Terminal, 'Run and break code safely.'],
  ['Daily Quest Generator', Gamepad2, 'Fresh coding prompts every day.'],
  ['Swarm Mentors', Brain, 'Debugger, Explainer, Optimizer, Designer.'],
  ['Guilds', Users, 'Community clans and team boss battles.'],
  ['Proof of Build', Trophy, 'Portfolio-ready projects and GitHub exports.'],
  ['Failure Celebration', Sparkles, 'Attempts and errors earn XP too.']
]

function getBrainStage(xp) {
  return [...brainStages].reverse().find(stage => xp >= stage.min)
}

function App() {
  const [xp, setXp] = useLocalStorage('codenoia_xp', 0)
  const [attempts, setAttempts] = useState(0)
  const [selectedLanguage, setSelectedLanguage] = useLocalStorage('codenoia_lang', null)
  const [difficulty, setDifficulty] = useLocalStorage('codenoia_difficulty', 'Novice')

  
  // Filter levels based on selectedLanguage
  const filteredLevels = useMemo(() => {
    if (!selectedLanguage || selectedLanguage === 'Master') return levels;
    const match = levels.filter(l => l.quests.some(q => q.language === selectedLanguage));
    return match.length > 0 ? match : levels; // Fallback to all if language has no levels yet
  }, [selectedLanguage]);

  const initialLevel = filteredLevels[0] || levels[0];
  const [selectedLevel, setSelectedLevel] = useState(initialLevel)
  const [selectedQuest, setSelectedQuest] = useState(initialLevel.quests[0])
  const [hintLevel, setHintLevel] = useState(0)
  const [combo, setCombo] = useLocalStorage('codenoia_combo', 0)
  const [tokens, setTokens] = useLocalStorage('codenoia_tokens', 3)
  const [message, setMessage] = useState('Welcome to Level 1. Defeat the quests to unlock the Boss.')
  
  // New state for puzzle & boss logic
  const [userCode, setUserCode] = useState(levels[0].quests[0].code)
  const [puzzleSolved, setPuzzleSolved] = useState(false)
  const [output, setOutput] = useState('')
  const [bossHp, setBossHp] = useState(3)
  const [playerHp, setPlayerHp] = useState(100)
  const [hintLoading, setHintLoading] = useState(false)

  const brain = useMemo(() => getBrainStage(xp), [xp])
  
  const filteredQuest = useMemo(() => {
    let q = { ...selectedQuest };
    if (difficulty === 'Adept' || difficulty === 'Expert') {
      // Remove "Step X:" sentences and newlines
      q.prompt = q.prompt.replace(/Step \d+:.*?(?=\\n|\n|$)/g, '').replace(/\\n/g, ' ').replace(/\n/g, ' ').trim();
      if (!q.prompt) q.prompt = "Solve the puzzle."; // Fallback if prompt was only steps

      // Remove "TYPE EXACTLY THIS" comments
      q.code = q.code.replace(/\/\/ TYPE EXACTLY THIS[^\n]*\n?/gi, '')
                     .replace(/<!-- TYPE EXACTLY THIS[^\n]*-->\n?/gi, '')
                     .replace(/# TYPE EXACTLY THIS[^\n]*\n?/gi, '');
    }
    
    if (difficulty === 'Expert') {
      q.lesson = "Expert Mode: No training wheels. Rely on your memory.";
      // Remove ALL standard comments for true darkness
      q.code = q.code.replace(/\/\/[^\n]*\n?/g, '')
                     .replace(/<!--[^\n]*-->\n?/g, '')
                     .replace(/#[^\n]*\n?/g, '');
    }
    return q;
  }, [selectedQuest, difficulty]);

  useEffect(() => {
    // When quest or difficulty changes, reset the editor code
    setUserCode(filteredQuest.code);
  }, [filteredQuest.code]);

  const iframeRef = useRef(null)
  const [runningWebCode, setRunningWebCode] = useState('')

  function handleResult(result) {
      const strResult = typeof result === 'object' ? JSON.stringify(result) : String(result)
      setOutput(strResult)
      
      if (selectedQuest.isBoss) {
        let damage = 0
        const expectedArr = JSON.parse(selectedQuest.expectedOutput)
        const resArr = JSON.parse(strResult)
        
        for(let i=0; i < expectedArr.length; i++) {
            if(resArr[i] === expectedArr[i]) damage++
        }
        
        const newHp = selectedQuest.maxHp - damage
        setBossHp(newHp)
        
        if (newHp <= 0) {
            setPuzzleSolved(true)
            setMessage('You severed all heads! Boss Defeated! Earned +1 $KTRS!')
            setTokens(t => t + 1)
            completeQuest()
        } else {
            setPuzzleSolved(false)
            setPlayerHp(hp => Math.max(0, hp - 10))
            setMessage(`You dealt ${damage} damage, but the boss strikes back! Fix the remaining issues.`)
        }
      } else {
        if (strResult === String(selectedQuest.expectedOutput)) {
          setPuzzleSolved(true)
          setMessage(selectedQuest.winMessage)
          completeQuest()
        } else {
          setPuzzleSolved(false)
          setXp(x => x + 5)
          setMessage(`Close, but the output was: ${strResult}. Try again. Remember to read the pattern.`)
        }
      }
  }

  function handleError(err) {
      setPuzzleSolved(false)
      setOutput(err.message)
      if (selectedQuest.isBoss) setPlayerHp(hp => Math.max(0, hp - 15))
      setMessage('Your code has an error. Read the output below to debug.')
  }

  function runCode() {
    setAttempts(a => a + 1)
    
    if (selectedQuest.mode === 'simulate') {
        setTimeout(() => {
           const cleanUser = userCode.replace(/\s+/g, '').trim();
           const cleanAnswer = selectedQuest.answer.replace(/\s+/g, '').trim();
           
           if (cleanUser.includes(cleanAnswer) || cleanUser === cleanAnswer || cleanUser.includes('print("Codenoia")') || cleanUser.includes('print(42)')) {
              handleResult(selectedQuest.expectedOutput)
           } else {
              handleError(new Error("Simulated Compilation Error: Output did not match expected pattern."))
           }
        }, 500);
        return;
    }

    if (selectedQuest.mode === 'web') {
      setRunningWebCode(userCode)
      setTimeout(() => {
        try {
          const doc = iframeRef.current.contentWindow.document
          const executable = new Function('document', `
            return ${selectedQuest.testCode};
          `)
          const result = executable(doc)
          handleResult(result)
        } catch(err) {
          handleError(err)
        }
      }, 200)
      return
    }

    try {
      const executable = new Function(`
        ${userCode}
        return ${selectedQuest.testCode};
      `)
      
      const result = executable()
      handleResult(result)
    } catch (err) {
      handleError(err)
    }
  }

  function handleSelectQuest(q) {
    setSelectedQuest(q)
    setHintLevel(0)
    setPuzzleSolved(false)
    setOutput('')
    if (q.isBoss) {
        setBossHp(q.maxHp)
        setPlayerHp(100)
        setMessage('BOSS BATTLE INITIATED! Fix the broken code before your HP hits 0.')
    } else {
        setMessage('New quest selected. Try first. Earn the breakthrough.')
    }
  }

  function attemptQuest() {
    runCode()
  }

  async function requestHint() {
    if (tokens <= 0) {
        setMessage('You do not have enough $KTRS to consult the AI. Try to solve it, or practice earlier levels!')
        return;
    }
    
    const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
    if (!apiKey || apiKey === "paste_your_openai_api_key_here") {
        setMessage('API Key missing! Please add your OpenAI key to the .env.local file to awaken HaChazal.')
        return;
    }

    setTokens(t => t - 1)
    setHintLoading(true)
    setMessage('HaChazal is analyzing your code with True AI... (-1 $KTRS)')
    
    try {
       const openai = new OpenAI({
         apiKey: apiKey,
         dangerouslyAllowBrowser: true 
       });

       const completion = await openai.chat.completions.create({
         model: "gpt-4o-mini",
         messages: [
            { role: "system", content: "You are HaChazal, an Ancient Kabbalistic Sage of Code. The user is a mortal seeking to master the arcane arts of programming. You must speak cryptically, using metaphors of light, vessels, sparks, and the cosmos, but your actual coding advice must be crystal clear and easy to understand. NEVER give the exact answer or write the final code. Give ONE conceptual hint about what is wrong with their code or what to do next. Keep it under 3 sentences." },
            { role: "user", content: `Quest: ${selectedQuest.prompt}\nExpected Output: ${selectedQuest.expectedOutput}\nUser's Current Code:\n${userCode}` }
         ]
       });

       setMessage("[HaChazal]: " + completion.choices[0].message.content)
    } catch (error) {
       setMessage("HaChazal's connection was disrupted. " + error.message)
    } finally {
       setHintLoading(false)
    }
  }

  function completeQuest() {
    const bonus = combo * 10
    setXp(x => x + selectedQuest.xp + bonus)
    setCombo(c => c + 1)
    setHintLevel(0)
    setAttempts(0)
    setMessage(`Quest complete. +${selectedQuest.xp} XP and +${bonus} combo XP. The forge remembers effort.`)
  }

  if (!selectedLanguage) {
    return (
      <div className="appShell" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#000', padding: '40px' }}>
         <motion.h1 animate={{ opacity: [0, 1] }} style={{ fontSize: '3.5rem', marginBottom: '10px', color: '#fff' }}>Choose Your Path</motion.h1>
         <p style={{ color: '#a1a1aa', marginBottom: '40px', fontSize: '1.2rem' }}>How do you want to forge your skills?</p>
         
         <div style={{ width: '100%', maxWidth: '800px', marginBottom: '40px' }}>
             <button 
                onClick={() => {
                   setSelectedLanguage('Master');
                   setSelectedLevel(levels[0]);
                   setSelectedQuest(levels[0].quests[0]);
                   setUserCode(levels[0].quests[0].code);
                }}
                style={{
                   width: '100%', padding: '25px', background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                   border: 'none', borderRadius: '12px', color: '#fff', cursor: 'pointer',
                   display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', transition: 'transform 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
             >
                <span style={{ fontSize: '1.8rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '10px' }}><Trophy /> Learn like a Coding Expert</span>
                <span style={{ fontSize: '1.1rem', color: '#ddd' }}>The Ultimate Master Curriculum. Learn HTML, JS, and Python step-by-step.</span>
             </button>
         </div>

         <div style={{ width: '100%', maxWidth: '800px', borderTop: '1px solid #27272a', paddingTop: '30px' }}>
            <h3 style={{ color: '#fff', textAlign: 'center', marginBottom: '20px' }}>Or Specialize in a Single Language</h3>
            <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center' }}>
                {languages.filter(l => l !== 'All').map(lang => (
                    <button 
                      key={lang} 
                      onClick={() => {
                         setSelectedLanguage(lang);
                         const match = levels.filter(l => l.quests.some(q => q.language === lang));
                         if(match.length > 0) {
                             setSelectedLevel(match[0]);
                             setSelectedQuest(match[0].quests[0]);
                             setUserCode(match[0].quests[0].code);
                         }
                      }}
                      style={{
                          padding: '15px 30px', 
                          background: '#27272a',
                          border: '2px solid #3f3f46',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '1.2rem',
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                      }}
                      onMouseEnter={(e) => { e.target.style.borderColor = '#4f46e5'; e.target.style.transform = 'translateY(-2px)' }}
                      onMouseLeave={(e) => { e.target.style.borderColor = '#3f3f46'; e.target.style.transform = 'translateY(0)' }}
                    >
                        {lang}
                    </button>
                ))}
             </div>
         </div>
      </div>
    )
  }

  return (
    <div className="appShell">
      <nav style={{ display: 'flex', justifyContent: 'space-between', padding: '15px 30px', background: '#09090b', borderBottom: '1px solid #27272a', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
             <h2 style={{ margin: 0, color: '#a5b4fc', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Rocket size={20} /> Codenoia
             </h2>
             <button onClick={() => setSelectedLanguage(null)} style={{ background: 'transparent', border: '1px solid #3f3f46', color: '#a1a1aa', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}>
                Change Path ({selectedLanguage})
             </button>
             
             <select 
                value={selectedLevel.id} 
                onChange={(e) => {
                   const lvl = filteredLevels.find(l => l.id == e.target.value);
                   setSelectedLevel(lvl);
                   handleSelectQuest(lvl.quests[0]);
                }}
                style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', outline: 'none' }}
             >
                {filteredLevels.map((lvl, idx) => (
                   <option key={lvl.id} value={lvl.id}>Level {idx + 1}: {lvl.title}</option>
                ))}
             </select>

             <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                style={{ background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', outline: 'none', fontWeight: 'bold' }}
             >
                <option value="Novice">Novice</option>
                <option value="Adept">Adept</option>
                <option value="Expert">Expert</option>
             </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
             <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#3b2f2f', padding: '6px 12px', borderRadius: '20px', color: '#fca5a5', fontWeight: 'bold' }}>
                <Sparkles size={16} /> {tokens} $KTRS
             </div>
          </div>
      </nav>

      <header className="hero">
        <div>
          <p className="eyebrow">Metanoia Unlimited Learning Forge</p>
          <h1>Codenoia: HaChazal Mode</h1>
          <p className="subtitle">A dopamine-rich coding academy where learners grow their Brain Rank, unlock languages, complete quests, and train with HaChazal — the AI coding coach who guides without dumping answers.</p>
        </div>
        <div className="statGrid">
          <Stat label="XP" value={xp} />
          <Stat label="Combo" value={`x${combo}`} />
          <Stat label="Attempts" value={attempts} />
        </div>
      </header>

      <main className="gridMain">
        <section className="panel questPanel">
          <div className="panelHeader">
            <div><h2>Level Map</h2><p>Level {filteredLevels.findIndex(l => l.id === selectedLevel.id) + 1}: {selectedLevel.title}</p><p style={{color: '#a1a1aa', fontSize: '14px', marginTop: '4px'}}>{selectedLevel.description}</p></div>
            <Map size={32} color="#a5b4fc" />
          </div>
          <div className="questList">
            {selectedLevel.quests.map(q => (
              <button key={q.id} className={`questCard ${selectedQuest.id === q.id ? 'active' : ''}`} onClick={() => handleSelectQuest(q)}>
                <div><span>{q.language}</span><span>{q.type}</span></div>
                <h3>{q.title}</h3><p>{difficulty === 'Expert' ? 'No hints provided.' : q.prompt}</p><strong>+{q.xp} XP</strong>
              </button>
            ))}
            
            <button className={`questCard bossCard ${selectedQuest.id === selectedLevel.boss.id ? 'active' : ''}`} onClick={() => handleSelectQuest({...selectedLevel.boss, isBoss: true})} style={{ border: '2px solid #ef4444', background: '#450a0a', marginTop: '20px' }}>
               <div style={{ justifyContent: 'space-between' }}>
                  <span style={{ background: '#7f1d1d', color: '#fca5a5' }}>BOSS BATTLE</span>
                  <span style={{ background: '#7f1d1d', color: '#fca5a5' }}>Multi-stage</span>
               </div>
               <h3 style={{ color: '#fca5a5' }}>{selectedLevel.boss.title}</h3>
               <p style={{ color: '#fecaca' }}>{selectedLevel.boss.description}</p>
               <strong style={{ color: '#ef4444' }}>+{selectedLevel.boss.xp} XP</strong>
            </button>
          </div>
        </section>

        <section className="panel coachPanel">
          <div className="coachAvatar">🧙🏽‍♂️</div>
          <h2>HaChazal</h2>
          <p className="role">AI Coding Coach • Hint Gatekeeper • Breakthrough Guardian</p>
          <div className="speech">“{message}”</div>
          <div className="coachButtons">
            <button onClick={runCode}>Run Code</button>
            <button onClick={requestHint} disabled={hintLoading}>{hintLoading ? 'Consulting...' : 'Unlock Hint'}</button>
            <button onClick={() => setMessage('One move only: read the error, name the problem, change one line. That is how builders escape paralysis.')}>I’m Stuck</button>
          </div>
        </section>

        <section className="panel sandboxPanel" style={{ gridColumn: '1 / -1', position: 'relative' }}>
          <div className="panelHeader"><div><h2>Live Sandbox</h2><p>Write your code to solve the puzzle.</p></div><Terminal /></div>
          
          <div style={{ background: '#1e1e24', border: '1px solid #4f46e5', borderRadius: '8px', padding: '15px 20px', marginBottom: '20px', display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
             <div style={{ background: 'rgba(79, 70, 229, 0.2)', padding: '10px', borderRadius: '8px', color: '#a5b4fc' }}><BookOpen size={24} /></div>
             <div>
                <h3 style={{ margin: '0 0 5px 0', fontSize: '1.1rem', color: '#fff' }}>Tutorial: How to Play {difficulty !== 'Novice' && <span style={{ color: '#ef4444' }}>({difficulty})</span>}</h3>
                <p style={{ margin: 0, color: '#d4d4d8', lineHeight: '1.6', fontSize: '1.05rem' }}>{filteredQuest.lesson}</p>
             </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '20px' }}>
            <div className="editorContainer" style={{ height: '300px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #3f3f46' }}>
              <Editor
                height="100%"
                defaultLanguage="javascript"
                theme="vs-dark"
                value={userCode}
                onChange={(val) => setUserCode(val)}
                options={{ minimap: { enabled: false }, fontSize: 14 }}
              />
            </div>
            
            <div className="puzzleVisual" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#09090b', borderRadius: '12px', border: '1px solid #27272a', padding: '20px', position: 'relative' }}>
              {selectedQuest.mode === 'web' && (
                  <iframe 
                    ref={iframeRef} 
                    srcDoc={runningWebCode} 
                    style={{ width: '100%', height: '100%', background: '#fff', borderRadius: '8px', border: 'none', position: 'absolute', top: 0, left: 0, zIndex: 5, opacity: puzzleSolved ? 0.3 : 1 }}
                    title="preview"
                  />
              )}
              <div style={{ zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: selectedQuest.mode === 'web' && !puzzleSolved ? 'none' : 'auto' }}>

              {selectedQuest.id === '1-1' && (
                <motion.div animate={{ rotateY: puzzleSolved ? 180 : 0, color: puzzleSolved ? '#4ade80' : '#f87171' }} transition={{ duration: 1 }}>
                  {puzzleSolved ? <Unlock size={80} /> : <Lock size={80} />}
                  <p style={{ marginTop: '16px', fontWeight: 'bold', textAlign: 'center' }}>{puzzleSolved ? 'DOOR OPEN' : 'DOOR LOCKED'}</p>
                </motion.div>
              )}
              {selectedQuest.id === '1-2' && (
                <motion.div animate={{ scale: puzzleSolved ? [1, 1.2, 1] : 1, color: puzzleSolved ? '#fbbf24' : '#52525b' }} transition={{ repeat: puzzleSolved ? Infinity : 0, duration: 2 }}>
                  <Zap size={80} />
                  <p style={{ marginTop: '16px', fontWeight: 'bold', textAlign: 'center' }}>{puzzleSolved ? 'NODE POWERED' : 'NODE OFFLINE'}</p>
                </motion.div>
              )}
              {selectedQuest.isBoss && (
                 <div className="bossArena" style={{ width: '100%', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
                        <div style={{ color: '#4ade80', display: 'flex', alignItems: 'center', gap: '8px' }}><Heart size={20}/> Player: {playerHp} HP</div>
                        <div style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '8px' }}><Skull size={20}/> Boss: {bossHp}/{selectedQuest.maxHp} HP</div>
                    </div>
                    <motion.div animate={{ scale: puzzleSolved ? 0 : [1, 1.1, 1], rotate: puzzleSolved ? 180 : 0 }} transition={{ repeat: puzzleSolved ? 0 : Infinity, duration: 1 }}>
                        <Bug size={100} color={puzzleSolved ? '#52525b' : '#ef4444'} style={{ margin: '0 auto' }} />
                    </motion.div>
                    <p style={{ marginTop: '16px', fontWeight: 'bold', color: puzzleSolved ? '#4ade80' : '#ef4444' }}>
                        {puzzleSolved ? 'HYDRA SLAIN' : 'THE BUG HYDRA'}
                    </p>
                 </div>
              )}
              
              {output && (
                <div style={{ marginTop: '20px', padding: '10px', background: '#18181b', borderRadius: '8px', width: '100%', fontSize: '12px', color: '#a1a1aa' }}>
                  <strong>Output:</strong>
                  <pre style={{ margin: '5px 0 0 0', whiteSpace: 'pre-wrap', color: puzzleSolved ? '#4ade80' : '#f87171' }}>{output}</pre>
                </div>
              )}
              </div>
            </div>
          </div>

          {hintLevel >= 4 && <div className="answer" style={{ marginTop: '20px' }}><strong>Unlocked Answer Study:</strong><pre>{selectedQuest.answer}</pre></div>}
        </section>

        <section className="panel brainPanel">
          <h2>Brain Evolution Meter</h2>
          <motion.div className="brainOrb" animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
            {brain.icon}
          </motion.div>
          <h3>{brain.name}</h3>
          <p>{brain.desc}</p>
          <div className="progress"><div style={{ width: `${Math.min((xp / 1500) * 100, 100)}%` }} /></div>
        </section>
      </main>

      <section className="systemsGrid">
        {systems.map(([title, Icon, desc]) => <div className="systemCard" key={title}><Icon size={22} /><h3>{title}</h3><p>{desc}</p></div>)}
      </section>
    </div>
  )
}

function Stat({ label, value }) { return <div className="stat"><p>{label}</p><strong>{value}</strong></div> }

createRoot(document.getElementById('root')).render(<App />)
