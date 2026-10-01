export type Risk = 'toxic' | 'caution' | 'lower'

export type PesticideRecord = {
  id: string
  name: string
  aliases: string[]
  category: string
  risk: Risk
  beeImpact: string
  saferPractice: string
  humanSafety: string
  sourceLabel: string
  sourceUrl: string
}

export type CheckRecord = {
  id: string
  pesticideId: string
  name: string
  risk: Risk
  createdAt: string
  location?: string
  weather?: string
}

export const pesticides: PesticideRecord[] = [
  {
    id: 'imidacloprid', name: 'Imidacloprid', aliases: ['Admire', 'Merit', 'neonicotinoid'], category: 'Neonicotinoid insecticide', risk: 'toxic',
    beeImpact: 'A systemic insecticide that can move through plants into pollen and nectar. EPA has identified potential risks to hives on some pollinator-attractive crops.',
    saferPractice: 'Use integrated pest management (IPM), avoid treating blooming plants when bees are present, and follow every pollinator restriction on the exact product label.',
    humanSafety: 'The product formulation and route of exposure determine human risk. Follow label PPE, first-aid, storage, and re-entry directions; keep children away from treated areas.',
    sourceLabel: 'EPA pollinator assessment', sourceUrl: 'https://archive.epa.gov/epa/pesticides/epa-releases-first-four-preliminary-risk-assessments-insecticides-potentially-harmful.html',
  },
  {
    id: 'clothianidin', name: 'Clothianidin', aliases: ['Poncho', 'Belay', 'neonicotinoid'], category: 'Neonicotinoid insecticide', risk: 'toxic',
    beeImpact: 'A systemic insecticide. Bees may be exposed through treated plants, dust, nectar, or pollen; risk varies with crop, application, and timing.',
    saferPractice: 'Check the crop-specific pollinator restrictions on the current label. Consider scouting and non-chemical IPM controls before treatment.',
    humanSafety: 'Do not infer human safety from the active ingredient alone. Follow the exact label’s signal word, protective equipment, first-aid, and restricted-entry instructions.',
    sourceLabel: 'EPA clothianidin & thiamethoxam review', sourceUrl: 'https://www.epa.gov/sites/default/files/2020-01/documents/clothianidin_and_thiamethoxam_pid_final_1.pdf',
  },
  {
    id: 'thiamethoxam', name: 'Thiamethoxam', aliases: ['Actara', 'Cruiser', 'neonicotinoid'], category: 'Neonicotinoid insecticide', risk: 'toxic',
    beeImpact: 'A systemic insecticide that can expose bees through plant residues and flowering resources. EPA evaluates both individual-bee and colony-level effects.',
    saferPractice: 'Avoid exposure during bloom and follow the product’s label restrictions for treated crops, drift, and pollinator notification.',
    humanSafety: 'Human precautions depend on the product and use. Read the label for PPE, first aid, storage, and re-entry intervals before handling.',
    sourceLabel: 'EPA clothianidin & thiamethoxam review', sourceUrl: 'https://www.epa.gov/sites/default/files/2020-01/documents/clothianidin_and_thiamethoxam_pid_final_1.pdf',
  },
  {
    id: 'permethrin', name: 'Permethrin', aliases: ['pyrethroid', 'Pounce', 'Ambush'], category: 'Pyrethroid insecticide', risk: 'toxic',
    beeImpact: 'Many permethrin products carry warnings for high toxicity to bees exposed directly or to residues. Risk depends on formulation and application conditions.',
    saferPractice: 'Do not spray blooming plants while bees are foraging. Reduce drift, choose targeted IPM methods, and obey the product label exactly.',
    humanSafety: 'Avoid skin and eye contact and breathing spray or dust. Use label-required PPE and follow first-aid directions for the specific product.',
    sourceLabel: 'Penn State pollinator guidance', sourceUrl: 'https://extension.psu.edu/pollinator-health-and-pesticides',
  },
  {
    id: 'bifenthrin', name: 'Bifenthrin', aliases: ['Talstar', 'Brigade', 'pyrethroid'], category: 'Pyrethroid insecticide', risk: 'toxic',
    beeImpact: 'Direct spray or residues may harm bees. The risk depends on where and when a specific formulation is used.',
    saferPractice: 'Avoid applications to blooming crops and flowering weeds when bees may forage. Use scouting, targeted controls, and label drift safeguards.',
    humanSafety: 'Use the label’s protective equipment, hygiene, storage, and re-entry instructions. Do not rely on the active ingredient name to identify the product’s human hazard.',
    sourceLabel: 'Penn State pollinator guidance', sourceUrl: 'https://extension.psu.edu/pollinator-health-and-pesticides',
  },
  {
    id: 'carbaryl', name: 'Carbaryl', aliases: ['Sevin', 'carbamate'], category: 'Carbamate insecticide', risk: 'toxic',
    beeImpact: 'EPA records and product warnings describe carbaryl as highly or extremely toxic to honey bees exposed to treatment or residues.',
    saferPractice: 'Avoid use on blooming plants and during bee activity. Prefer non-chemical IPM options where practical and check the specific crop label.',
    humanSafety: 'Some carbaryl products can be harmful if swallowed, inhaled, or absorbed. Follow the product label’s PPE and first-aid directions.',
    sourceLabel: 'EPA carbaryl fact sheet', sourceUrl: 'https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=91024KL8.TXT',
  },
  {
    id: 'sulfoxaflor', name: 'Sulfoxaflor', aliases: ['Transform', 'Closer'], category: 'Sulfoximine insecticide', risk: 'toxic',
    beeImpact: 'EPA product language warns that sulfoxaflor is highly toxic to bees exposed directly or to residues on blooming crops or weeds; labels include crop-specific safeguards.',
    saferPractice: 'Follow the exact crop-specific label. EPA describes bloom restrictions, timing limits, drift reduction, and beekeeper notification for certain uses.',
    humanSafety: 'Worker protections and re-entry intervals differ by product. Use the exact label and safety data sheet for PPE and exposure instructions.',
    sourceLabel: 'EPA sulfoxaflor pollinator protections', sourceUrl: 'https://www.epa.gov/ingredients-used-pesticide-products/sulfoxaflor',
  },
  {
    id: 'chlorothalonil', name: 'Chlorothalonil', aliases: ['Bravo', 'Daconil'], category: 'Broad-spectrum fungicide', risk: 'caution',
    beeImpact: 'Fungicides are not automatically harmless to bees. Research reports impacts to larvae and possible stronger effects in mixtures with some hive miticides.',
    saferPractice: 'Avoid unnecessary treatments during bloom. Check product and crop directions, and avoid mixing products without expert label-based guidance.',
    humanSafety: 'Formulations vary. Follow the label’s PPE, first-aid, storage, and re-entry directions, especially around children and anyone with health vulnerabilities.',
    sourceLabel: 'Penn State pesticides & pollinators', sourceUrl: 'https://extension.psu.edu/pesticides-and-pollinators',
  },
  {
    id: 'captan', name: 'Captan', aliases: ['Captan fungicide'], category: 'Fungicide', risk: 'caution',
    beeImpact: 'Captan is a fungicide, but formulation ingredients and mixtures can affect bee brood. Ingredient-level ratings do not capture every product or exposure.',
    saferPractice: 'Read the full label and avoid spraying flowering plants with bees present. Seek crop-specific extension advice before combining products.',
    humanSafety: 'Avoid contact with eyes, skin, and spray mist. Use the exact product label for PPE, first aid, and re-entry instructions.',
    sourceLabel: 'Penn State pesticides & pollinators', sourceUrl: 'https://extension.psu.edu/pesticides-and-pollinators',
  },
  {
    id: 'glyphosate', name: 'Glyphosate', aliases: ['Roundup', 'herbicide'], category: 'Herbicide', risk: 'lower',
    beeImpact: 'Generally lower acute toxicity to honey bees than many insecticides, but this does not make every formulation or exposure risk-free. Removing flowering weeds can also reduce forage.',
    saferPractice: 'Use targeted weed management and preserve flowering habitat where appropriate. Prevent drift onto flowering plants and follow the exact label.',
    humanSafety: 'Human hazards and PPE depend on the formulated product. Read the signal word, first-aid, PPE, and re-entry directions on that label.',
    sourceLabel: 'Penn State pollinator health', sourceUrl: 'https://extension.psu.edu/pollinator-health-and-pesticides',
  },
  {
    id: 'bt', name: 'Bacillus thuringiensis (Bt)', aliases: ['B.t.', 'Bacillus thuringiensis', 'Dipel', 'biopesticide'], category: 'Microbial insecticide', risk: 'caution',
    beeImpact: 'Bt products target particular insect larvae, but product strains, formulations, and pollinator directions differ. Verify the exact product label before use around bees.',
    saferPractice: 'Choose a product labeled for the target pest and crop. Avoid unnecessary broad-area applications and protect flowering plants from spray drift.',
    humanSafety: '“Biological” does not mean safe to handle without precautions. Follow the product label for PPE, first aid, storage, and re-entry.',
    sourceLabel: 'EPA biopesticide information', sourceUrl: 'https://www.epa.gov/ingredients-used-pesticide-products/biopesticides',
  },
  {
    id: 'insecticidal-soap', name: 'Insecticidal soap', aliases: ['potassium salts of fatty acids', 'Safer Soap', 'soap spray'], category: 'Contact insecticide', risk: 'caution',
    beeImpact: 'Contact products can harm bees if they are directly sprayed. Lower persistence does not prevent harm during direct exposure.',
    saferPractice: 'Use only when needed, target affected plants, and avoid spraying bees or open blooms. Verify that the product is labeled for the intended crop and pest.',
    humanSafety: 'Avoid eye contact and follow label directions for mixing, PPE, and first aid. Household detergents are not interchangeable with registered insecticidal soaps.',
    sourceLabel: 'Penn State pollinator guidance', sourceUrl: 'https://extension.psu.edu/pollinator-health-and-pesticides',
  },
]

export const riskLabels: Record<Risk, string> = {
  toxic: 'Toxic to bees',
  caution: 'Use caution around bees',
  lower: 'Lower bee risk',
}

export const EPA_LABEL_SEARCH = 'https://ordspub.epa.gov/ords/pesticides/f?p=113:1:::::1::'
export const STORAGE_KEY = 'bee-chemistry-checks-v1'
