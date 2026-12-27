import config from './config.js'
import {h,link,fields} from './ui.js'
export default function how(root){
  root.append(h('h1','How it works'),h('p','Each dot is a public work. Nearby dots have similar text. Distance suggests a topic in common, not quality or agreement.'),
    h('h2','What we store'),h('p','Find my place uses your text once. Keep this place saves it to a profile. Following, posting or joining also starts an anonymous profile if you need one.',
      config.supabaseUrl?'':' Your access key stays in this browser. No email is needed.'),
    config.supabaseUrl && h('p',"Your email address lets you in. It's held by our login provider (Supabase, in the EU) and isn't linked to your profile here. Your profile has its own key, kept in this browser."),
    config.supabaseUrl && h('p','The hosting services keep ordinary technical logs.'),
    h('p','Only you can see your history and full follow list. Matches can identify a shared question. Comments and proposals are public. Only the intent owner sees your join note and handle or public name.'),
    h('h2','Who sees what'),h('p','Each field has its own setting. Only me keeps it private. Use for matching permits comparisons without showing the text. Public lets anyone read it.'),
    h('table',h('thead',h('tr',h('th','Field'),h('th','Default'),h('th','Other choices'))),
      h('tbody',Object.entries(fields).map(([k,label])=>{
        const matching=['about','learn','offer'].includes(k)
        return h('tr',h('td',label),h('td',matching?'Use for matching':'Only me'),h('td',matching?'Only me or Public':'Public'))
      }))),
    h('h2','How matching works'),h('p','A language model turns text into numbers for comparison. Six close works set your position. The map shows this position when your work description allows matching or is public.'),
    h('p','We look for shared questions, similar work and offers that match what someone wants to learn. A match can suggest a shared interest even when the words stay hidden.'),
    h('h2','Sealed intents'),h('p',"A sealed intent publishes a fingerprint of your text, not the text. If you reveal it later, anybody can check that it matches. That shows the text existed on that date. It doesn't prove the idea was yours first."),
    h('h2','Sources and limits'),h('p','The map uses selected EuCAIFCon contributions and arXiv papers by fellows. Author lines come from public records. They do not create profiles. ',link('#/us','See coverage and gaps.')),
    h('p','Examples are fictional and excluded from statistics. Lost keys cannot be recovered.'),
    h('p','You can export or delete your data in ',link('#/me','My profile'),'. Ledger entries remain labelled Deleted member.'),
    h('h2',"What this can't do yet"),h('ul',h('li','Sign in with ORCID or CERN'),
      h('li','Send email or messages between members'),h('li','Update automatically from arXiv'),h('li','Moderate contributions')))
}
