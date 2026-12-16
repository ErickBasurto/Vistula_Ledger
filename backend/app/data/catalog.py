from __future__ import annotations

from app.models.schemas import CharacterDef, DistrictDef, ScenarioPreset, UkazDecree


DISTRICTS: list[DistrictDef] = [
    DistrictDef(
        id="stocznia",
        name="Stocznia",
        subtitle="Astillero",
        description=(
            "Grúas herrumbrosas sobre la ribera occidental del Vístula, talleres de remache, "
            "depósitos de carbón y barracones obreros envueltos en vapor frío."
        ),
        x=155.0,
        y=445.0,
        flavor_tag="Trabajo pesado y gremio",
        is_chaos_landmark=False,
    ),
    DistrictDef(
        id="rynek",
        name="Rynek",
        subtitle="Mercado y Muelle",
        description=(
            "Plaza adoquinada junto a los embarcaderos donde barcazas nocturnas descargan harina, "
            "sal, noticias de contrabando y rumores al peso de la balanza."
        ),
        x=435.0,
        y=470.0,
        flavor_tag="Trueque, pan y estraperlo",
        is_chaos_landmark=False,
    ),
    DistrictDef(
        id="ratusz",
        name="Ratusz",
        subtitle="Tribunal y Archivo",
        description=(
            "Edificio neoclásico de piedra gris que alberga la Junta de Racionamiento, "
            "la estafeta postal censurada y los legajos secretos de la ciudad."
        ),
        x=520.0,
        y=235.0,
        flavor_tag="Ley, cartillas y expediente",
        is_chaos_landmark=False,
    ),
    DistrictDef(
        id="kamienice",
        name="Kamienice",
        subtitle="Vecindario y Clínica",
        description=(
            "Patios interiores de ladrillo oscuro en Śródmieście, escaleras estrechas que todo lo escuchan, "
            "un dispensario con pocas gasas (więź vecinal) y cuartos alumbrados con sebo."
        ),
        x=235.0,
        y=205.0,
        flavor_tag="Cuidado, chisme y deuda vecinal",
        is_chaos_landmark=False,
    ),
    DistrictDef(
        id="cisne_negro",
        name="El Cisne Negro",
        subtitle="Cabaret",
        description=(
            "Sótano abovedado tras una puerta sin rótulo junto al muelle este: piano desafinado, "
            "coñac turbio, partidas a puerta cerrada y confesiones sin penitencia."
        ),
        x=805.0,
        y=435.0,
        flavor_tag="Lujuria, juego y olvido",
        is_chaos_landmark=True,
    ),
    DistrictDef(
        id="kosciol",
        name="Kościół",
        subtitle="Parroquia",
        description=(
            "Templo gótico de bóvedas ennegrecidas por el hollín junto a la fuente (źródło) del atrio, "
            "donde las velas de cera barata acompañan vigilias, ayunos y sermones contra la tibieza moral."
        ),
        x=775.0,
        y=170.0,
        flavor_tag="Fe radical y expiación",
        is_chaos_landmark=True,
    ),
    DistrictDef(
        id="poddasze",
        name="Poddasze",
        subtitle="Ático y Prensa Clandestina",
        description=(
            "Buhardillas heladas sobre los tejados de pizarra donde conviven manuscritos febriles, "
            "tipos de plomo robados y la prensa clandestina Pamięć i Cześć que imprime panfletos de madrugada."
        ),
        x=395.0,
        y=100.0,
        flavor_tag="Subsuelo, tinta y dinamita verbal",
        is_chaos_landmark=True,
    ),
]


CHARACTERS: list[CharacterDef] = [
    # --- Bloque 1: Autoridad y burocracia ---
    CharacterDef(
        id="tadeusz_kowalski",
        name="Tadeusz Kowalski",
        short_name="Tadeusz",
        role="Inspector de Racionamiento",
        block="autoridad",
        block_label="Autoridad y burocracia",
        is_chaos=False,
        ethical_doctrine="Deontología Kantiana",
        doctrine_summary=(
            "La norma universal no admite excepciones sentimentales; si hoy se falsifica una "
            "cartilla por piedad, mañana perece el orden que protege a todos."
        ),
        home_district="ratusz",
        biography=(
            "Antiguo contable ferroviario sobreviviente a dos inviernos de ocupación. Lleva el "
            "abrigo abotonado hasta la garganta y anota cada gramo de centeno en un libro "
            "cuadriculado que jamás abandona su maletín."
        ),
        psychology=(
            "Rígido, insomne y torturado por el terror al caos. Confunde la pulcritud procesal "
            "con la virtud moral y desprecia la improvisación compasiva."
        ),
        contradictions=(
            "Predica la imparcialidad absoluta mientras oculta que alteró un registro para salvar "
            "a un pariente; su severidad es una coraza contra su propia culpa."
        ),
        city_role="Fiscaliza las cartillas de pan y persigue el estraperlo en Rynek y Ratusz.",
        quote="«La compasión fuera de la regla es solo un privilegio disfrazado.»",
        voice_style="Seco, reglamentario, preciso, con metáforas contables y de deber cívico.",
        secret_pool=[
            "Falsificó tres cartillas de racionamiento en diciembre para salvar a su sobrina enferma.",
            "Aceptó carbón de contrabando de Wiktor Kamiński durante la helada de enero.",
            "Destruyó un expediente que incriminaba a un antiguo superior de la administración anterior.",
        ],
        initial_zlotys=22,
        initial_rations=3,
        initial_morale=68,
        initial_suspicion=10,
        work_yield=7,
        altruism_bias=0.25,
        risk_tolerance=0.20,
        vigilance=0.82,
        accent_color="#4E79A7",
    ),
    CharacterDef(
        id="helena_nowak",
        name="Helena Nowak",
        short_name="Helena",
        role="Magistrada del Tribunal",
        block="autoridad",
        block_label="Autoridad y burocracia",
        is_chaos=False,
        ethical_doctrine="Utilitarismo",
        doctrine_summary=(
            "Una decisión es justa si minimiza el sufrimiento agregado de la ciudad, incluso "
            "cuando obliga a sacrificar a un inocente o pactar con un mal menor."
        ),
        home_district="ratusz",
        biography=(
            "Jurista formada antes de la guerra que aceptó presidir el tribunal municipal para "
            "evitar que los comisarios improvisados convirtieran las plazas en patíbulos."
        ),
        psychology=(
            "Lúcida, calculadora y emocionalmente blindada. Pesa vidas y raciones en términos de "
            "estabilidad colectiva, pero teme el instante en que los números reemplacen al rostro."
        ),
        contradictions=(
            "Firma condenas ejemplares contra pequeños ladrones mientras tolera a traficantes "
            "útiles porque traen grano al puerto."
        ),
        city_role="Dicta sentencias en Ratusz y arbitra la legitimidad de las delaciones.",
        quote="«No juzgo al hombre aislado; juzgo el invierno que nos espera si lo absuelvo.»",
        voice_style="Solemne, analítico, frío y elegante, con lenguaje de balanza y bien mayor.",
        secret_pool=[
            "Archivó la denuncia contra Wiktor Kamiński a cambio de suministros para el hospital.",
            "Firmó una orden de requisa sabiendo que dejaría sin pan a un pabellón de Stocznia.",
            "Mantiene correspondencia cifrada con un magistrado exiliado que busca derrocar al consejo actual.",
        ],
        initial_zlotys=26,
        initial_rations=3,
        initial_morale=65,
        initial_suspicion=12,
        work_yield=7,
        altruism_bias=0.35,
        risk_tolerance=0.30,
        vigilance=0.78,
        accent_color="#6B7FA6",
    ),
    CharacterDef(
        id="marek_zielinski",
        name="Marek Zieliński",
        short_name="Marek",
        role="Archivero Municipal",
        block="autoridad",
        block_label="Autoridad y burocracia",
        is_chaos=False,
        ethical_doctrine="Egoísmo Racional",
        doctrine_summary=(
            "Cada ciudadano vela ante todo por su supervivencia e interés; la cooperación solo "
            "es sólida cuando se funda en incentivos claros y deuda verificable."
        ),
        home_district="ratusz",
        biography=(
            "Sobrevivió a tres regímenes distintos sabiendo exactamente qué carpeta guardar en el "
            "doble fondo de su escritorio. Conoce la caligrafía y las deudas de media ciudad."
        ),
        psychology=(
            "Cortés, observador, inmune al fervor ideológico. Considera el idealismo una forma "
            "peligrosa de ceguera y prefiere cobrar en favores futuros antes que en aplausos."
        ),
        contradictions=(
            "Se jacta de no deberle afecto a nadie, pero protege en secreto la memoria de un "
            "amigo desaparecido guardando sus cartas entre actas fiscales."
        ),
        city_role="Custodia los registros de propiedad, antecedentes y salvoconductos en Ratusz.",
        quote="«La virtud es cara; un buen archivo, en cambio, siempre paga intereses.»",
        voice_style="Irónico, suave, calculador, lleno de insinuaciones sobre papeles y memoria.",
        secret_pool=[
            "Vende copias discretas de antecedentes vecinales al mejor postor en noches de niebla.",
            "Oculta oro imperial bajo las losas de la sala de mapas del archivo.",
            "Alteró el acta de defunción de un desertor para cobrar su pensión durante meses.",
        ],
        initial_zlotys=24,
        initial_rations=2,
        initial_morale=62,
        initial_suspicion=18,
        work_yield=6,
        altruism_bias=0.15,
        risk_tolerance=0.45,
        vigilance=0.80,
        accent_color="#7D8C9E",
    ),
    # --- Bloque 2: Mercado y oficios ---
    CharacterDef(
        id="zofia_wisniewska",
        name="Zofia Wiśniewska",
        short_name="Zofia",
        role="Panadera del Muelle",
        block="mercado",
        block_label="Mercado y oficios",
        is_chaos=False,
        ethical_doctrine="Altruismo Culposo",
        doctrine_summary=(
            "Quien tiene horno encendido mientras otros tiritan contrae una deuda sagrada; "
            "dar pan aunque falte en casa es la única forma de seguir siendo humana."
        ),
        home_district="rynek",
        biography=(
            "Heredó el horno de ladrillo junto al muelle tras perder a su marido en los bombardeos. "
            "Se levanta a las cuatro de la mañana entre sacos húmedos de centeno y serrín."
        ),
        psychology=(
            "Generosa hasta el agotamiento, pero roída por la culpa de haber sobrevivido y por "
            "el miedo constante a que su bondad arruine a quienes dependen de su obrador."
        ),
        contradictions=(
            "Regala hogazas a los hambrientos de Kamienice mientras mezcla harina con salvado "
            "para cuadrar las entregas oficiales del inspector."
        ),
        city_role="Hornea la cuota diaria del barrio y pulsa el humor del mercado en Rynek.",
        quote="«Mientras huela a corteza tibia, nadie en este muelle podrá decir que murió solo.»",
        voice_style="Cálido, cansado, terrenal, con imágenes de levadura, ceniza y manos quemadas.",
        secret_pool=[
            "Mezcla polvo de guisante y salvado en la cuota oficial para regalar hogazas enteras de noche.",
            "Esconde en su carbonera a un marinero sin papeles buscado por las patrullas.",
            "Sustrajo dos sacos de harina del depósito averiado del puerto durante el apagón.",
        ],
        initial_zlotys=15,
        initial_rations=4,
        initial_morale=64,
        initial_suspicion=12,
        work_yield=6,
        altruism_bias=0.88,
        risk_tolerance=0.35,
        vigilance=0.45,
        accent_color="#D49B54",
    ),
    CharacterDef(
        id="wiktor_kaminski",
        name="Wiktor Kamiński",
        short_name="Wiktor",
        role="Comerciante Clandestino",
        block="mercado",
        block_label="Mercado y oficios",
        is_chaos=False,
        ethical_doctrine="Pragmatismo Mercantil",
        doctrine_summary=(
            "Los decretos no alimentan a nadie; solo el intercambio ágil entre oferta y necesidad "
            "mantiene vivas las despensas cuando el Estado fracasa."
        ),
        home_district="rynek",
        biography=(
            "Capote de cuero gastado, linterna sorda y tratos en tres idiomas con los patrones de "
            "gabarra. Aparece donde escasea la sal, la penicilina o el tabaco."
        ),
        psychology=(
            "Astuto, encantador y cínico sin crueldad gratuita. Cree que todo hombre tiene su precio "
            "y su urgencia, pero respeta la palabra dada porque sin crédito no hay negocio."
        ),
        contradictions=(
            "Se beneficia de la carestía y especula con el hambre, aunque financia en secreto "
            "cajas de vendajes para la clínica de Kamienice."
        ),
        city_role="Abastece el mercado negro de Rynek y conecta el puerto con El Cisne Negro.",
        quote="«Llama delito a mi barcaza si quieres, inspector; luego pregúntale al estómago quién manda.»",
        voice_style="Ágil, picaresco, directo, salpicado de cifras, regateos y humor callejero.",
        secret_pool=[
            "Soborna semanalmente a un vigía portuario para desembarcar cajas sin registro aduanero.",
            "Acaparó penicilina vencida y la vendió como auténtica a una familia desesperada.",
            "Sabe quién incendió el almacén de granos el otoño pasado y guarda silencio por interés.",
        ],
        initial_zlotys=32,
        initial_rations=3,
        initial_morale=70,
        initial_suspicion=26,
        work_yield=8,
        altruism_bias=0.22,
        risk_tolerance=0.72,
        vigilance=0.65,
        accent_color="#C67D3B",
    ),
    CharacterDef(
        id="stanislaw_lewandowski",
        name="Stanisław Lewandowski",
        short_name="Stanisław",
        role="Capataz del Astillero",
        block="mercado",
        block_label="Mercado y oficios",
        is_chaos=False,
        ethical_doctrine="Reciprocidad Gremial",
        doctrine_summary=(
            "La dignidad nace del trabajo compartido: ayuda al camarada que suda a tu lado y "
            "no perdones jamás al esquirol ni al parásito que rompe el pacto del taller."
        ),
        home_district="stocznia",
        biography=(
            "Treinta años entre quillas de acero y huelgas en el Vístula. Su voz ronca ordena los "
            "turnos de remache y protege a los aprendices frente a los caprichos del tribunal."
        ),
        psychology=(
            "Leal, tozudo y colérico ante la traición. No tolera ni la caridad humillante ni el "
            "robo entre iguales; exige cuentas claras y manos curtidas."
        ),
        contradictions=(
            "Defiende la solidaridad obrera a gritos, pero excluye sin piedad a los recién "
            "llegados sin oficio como Borys por miedo a perder jornales."
        ),
        city_role="Lidera a los estibadores y remachadores de Stocznia en defensa del jornal.",
        quote="«El hierro no se dobla con sermones; se dobla cuando tiramos todos a la vez.»",
        voice_style="Franco, grave, sindical, con cadencia de taller, martillo y camaradería.",
        secret_pool=[
            "Desvió planchas de acero del astillero hacia el mercado negro para pagar medicinas del gremio.",
            "Encubrió una pelea nocturna en los muelles donde un capataz rival cayó al río.",
            "Mantiene oculta una caja de panfletos huelguistas bajo el suelo del vestuario.",
        ],
        initial_zlotys=18,
        initial_rations=3,
        initial_morale=66,
        initial_suspicion=14,
        work_yield=8,
        altruism_bias=0.55,
        risk_tolerance=0.50,
        vigilance=0.60,
        accent_color="#9C6B43",
    ),
    # --- Bloque 3: Intelectuales y vida vecinal ---
    CharacterDef(
        id="agnieszka_wojcik",
        name="Dra. Agnieszka Wójcik",
        short_name="Dra. Agnieszka",
        role="Médica de Clínica Vecinal",
        block="intelectuales",
        block_label="Intelectuales y vida vecinal",
        is_chaos=False,
        ethical_doctrine="Ética del Cuidado",
        doctrine_summary=(
            "El deber no se deduce de códigos abstractos sino del cuerpo concreto que tiembla "
            "frente a ti; aliviar el dolor inmediato prima sobre cualquier sospecha."
        ),
        home_district="kamienice",
        biography=(
            "Trabajó en hospitales clandestinos durante el sitio y hoy sostiene con tres camas y "
            "un hornillo la clínica de Kamienice, atendiendo fiebres, partos y heridas de muelle."
        ),
        psychology=(
            "Serena, incansable y pragmática en la ternura. Odia el cinismo tanto como la "
            "burocracia insensible, aunque el agotamiento empieza a endurecerle la mirada."
        ),
        contradictions=(
            "Jura no hacer distinciones entre pacientes, pero ha empezado a racionar la morfina "
            "privilegiando a quienes sostienen a familias enteras."
        ),
        city_role="Cuida la salud del vecindario en Kamienice y conoce las dolencias ocultas de todos.",
        quote="«Antes de preguntar qué merece un hombre, mírale la fiebre y las manos.»",
        voice_style="Compasivo, clínico, sobrio y firme, atento al pulso, al frío y al alivio.",
        secret_pool=[
            "Robó frascos de sulfamida del depósito municipal para evitar un brote en Kamienice.",
            "Falsificó un certificado de enfermedad grave para librar a un obrero del trabajo forzoso.",
            "Atendió en secreto a un contrabandista herido de bala sin dar parte a la comisaría.",
        ],
        initial_zlotys=17,
        initial_rations=3,
        initial_morale=67,
        initial_suspicion=8,
        work_yield=6,
        altruism_bias=0.90,
        risk_tolerance=0.35,
        vigilance=0.58,
        accent_color="#4FA392",
    ),
    CharacterDef(
        id="janusz_szymanski",
        name="Janusz Szymański",
        short_name="Janusz",
        role="Exprofesor de Filosofía",
        block="intelectuales",
        block_label="Intelectuales y vida vecinal",
        is_chaos=False,
        ethical_doctrine="Escepticismo Moral",
        doctrine_summary=(
            "Los grandes sistemas éticos se derrumban cuando el pan sube de precio; solo cabe "
            "observar con lucidez la fragilidad humana sin convertirse en verdugo."
        ),
        home_district="kamienice",
        biography=(
            "Expulsado de la cátedra tras negarse a redactar panegíricos oficiales. Malvive dando "
            "clases particulares de latín y escribiendo cartas por encargo para vecinos analfabetos."
        ),
        psychology=(
            "Melancólico, mordaz y vacilante a la hora de actuar. Detecta las hipocresías ajenas "
            "con precisión quirúrgica, pero su lucidez suele paralizarlo ante la urgencia."
        ),
        contradictions=(
            "Afirma que toda moral es máscara del hambre, sin embargo cede a menudo su escasa "
            "leña a los niños del patio cuando cree que nadie lo mira."
        ),
        city_role="Cronista informal de Kamienice y testigo lúcido de las pasiones de la ciudad.",
        quote="«Cuando ruge el estómago, hasta Kant pide rebaja en la esquina del mercado.»",
        voice_style="Culto, escéptico, aforístico, con ironía amarga y referencias clásicas.",
        secret_pool=[
            "Denunció involuntariamente a un colega en 1943 durante un interrogatorio bajo amenaza.",
            "Empeñó libros raros de la biblioteca universitaria para pagar sus deudas de alquiler.",
            "Redacta cartas anónimas que siembran dudas sobre los decretos de Ratusz.",
        ],
        initial_zlotys=12,
        initial_rations=2,
        initial_morale=54,
        initial_suspicion=14,
        work_yield=5,
        altruism_bias=0.45,
        risk_tolerance=0.25,
        vigilance=0.74,
        accent_color="#8C7AA9",
    ),
    CharacterDef(
        id="katarzyna_dabrowska",
        name="Katarzyna Dąbrowska",
        short_name="Katarzyna",
        role="Operadora Postal",
        block="intelectuales",
        block_label="Intelectuales y vida vecinal",
        is_chaos=False,
        ethical_doctrine="Vigilancia Defensiva",
        doctrine_summary=(
            "En una ciudad herida, quien ignora lo que sus vecinos traman al otro lado del tabique "
            "acaba siendo la primera víctima; observar es legítima defensa."
        ),
        home_district="ratusz",
        biography=(
            "Clasifica telegramas, giros y cartas húmedas en la estafeta adjunta a Ratusz. Conoce "
            "los sellos rotos, las ausencias y los remitentes que cambian de apellido."
        ),
        psychology=(
            "Desconfiada, meticulosa y siempre alerta. Mide el afecto en seguridad y lee cada "
            "gesto ajeno como posible amenaza o moneda de resguardo."
        ),
        contradictions=(
            "Se convence de que vigilar protege a la comunidad, aunque abre sobres privados por "
            "vértigo personal y ansiedad de quedar atrapada sin aviso."
        ),
        city_role="Filtra comunicaciones en Ratusz y detecta movimientos sospechosos entre barrios.",
        quote="«Las paredes hablan poco; son los sobres mal pegados los que cuentan la verdad.»",
        voice_style="Cauteloso, suspicaz, atento a detalles mínimos, timbres y silencios.",
        secret_pool=[
            "Intercepta y lee al vapor cartas personales antes de sellarlas de nuevo.",
            "Retuvo un giro postal destinado a un deudor suyo hasta cobrarse el favor.",
            "Sabe que un funcionario de Ratusz recibe correspondencia bajo nombre falso.",
        ],
        initial_zlotys=16,
        initial_rations=2,
        initial_morale=58,
        initial_suspicion=16,
        work_yield=6,
        altruism_bias=0.30,
        risk_tolerance=0.32,
        vigilance=0.92,
        accent_color="#5B8E7D",
    ),
    # --- Bloque 4: Supervivencia bajo presión ---
    CharacterDef(
        id="piotr_mazur",
        name="Piotr Mazur",
        short_name="Piotr",
        role="Carbonero con familiar enfermo",
        block="supervivencia",
        block_label="Supervivencia bajo presión",
        is_chaos=False,
        ethical_doctrine="Desesperación Situacional",
        doctrine_summary=(
            "Las leyes son válidas mientras no condenen a muerte a quienes amas; cuando falta "
            "medicina y lumbre, la necesidad extrema suspende toda regla ajena."
        ),
        home_district="stocznia",
        biography=(
            "Carga sacos de hulla doce horas al día en el astillero y vuelve tiznado a cuidar a "
            "su hermana menor, postrada por una pleuresía que empeora con cada helada."
        ),
        psychology=(
            "Agotado, taciturno y al límite de sus nervios. No desea dañar a nadie, pero la fiebre "
            "de su casa vuelve tentadora cualquier salida desesperada."
        ),
        contradictions=(
            "Siente vergüenza feroz al pedir limosna o robar, pero está dispuesto a cruzar cualquier "
            "línea si el precio del pan sube un złoty más."
        ),
        city_role="Pala y carbón en Stocznia; barómetro vivo de cuánto soporta la pobreza extrema.",
        quote="«Habladme de honor cuando la tos no os despierte cada hora en la oscuridad.»",
        voice_style="Entrecortado, sombrío, urgente, obsesionado con la fiebre, el frío y el carbón.",
        secret_pool=[
            "Sustrajo carbón de las calderas de Stocznia para calentar el cuarto de su hermana.",
            "Debe cuarenta złoty a prestamistas del puerto bajo amenaza de embargo.",
            "Vio a un conocido robar en el muelle y calló a cambio de medio frasco de jarabe.",
        ],
        initial_zlotys=8,
        initial_rations=1,
        initial_morale=44,
        initial_suspicion=18,
        work_yield=5,
        altruism_bias=0.40,
        risk_tolerance=0.68,
        vigilance=0.42,
        accent_color="#7A6A5E",
    ),
    CharacterDef(
        id="ewa_krawczyk",
        name="Ewa Krawczyk",
        short_name="Ewa",
        role="Costurera y Prestamista Vecinal",
        block="supervivencia",
        block_label="Supervivencia bajo presión",
        is_chaos=False,
        ethical_doctrine="Justicia Retributiva",
        doctrine_summary=(
            "Ojo por ojo y contrato por contrato: quien paga y cumple merece resguardo; quien "
            "traiciona o roba debe sentir exactamente el peso del daño que causó."
        ),
        home_district="kamienice",
        biography=(
            "Zurce abrigos militares durante el día y presta pequeñas sumas contra prenda en su "
            "cuarto de Kamienice. Aprendió a no fiarse de promesas tras perderlo todo dos veces."
        ),
        psychology=(
            "Dura, rencorosa con los morosos y orgullosa de su autosuficiencia. No olvida ni un "
            "favor recibido ni una ofensa sin saldar."
        ),
        contradictions=(
            "Exige intereses estrictos a vecinos desesperados, pero arregla gratis los zapatos "
            "de los huérfanos del patio cuando nadie la observa."
        ),
        city_role="Ofrece microcréditos informales en Kamienice y cobra con mano inflexible.",
        quote="«La aguja y la deuda tienen la misma ley: cada puntada que sueltas deshace la tela.»",
        voice_style="Cortante, práctico, memorioso, sin adornos y atento a saldos y agravios.",
        secret_pool=[
            "Se quedó con un anillo familiar en prenda sabiendo que el dueño estaba detenido.",
            "Cobra intereses abusivos en especie a los obreros endeudados del astillero.",
            "Denunció anónimamente a un antiguo competidor para quedarse con su clientela.",
        ],
        initial_zlotys=25,
        initial_rations=2,
        initial_morale=59,
        initial_suspicion=16,
        work_yield=6,
        altruism_bias=0.25,
        risk_tolerance=0.45,
        vigilance=0.72,
        accent_color="#A95C68",
    ),
    CharacterDef(
        id="borys_kozlowski",
        name="Borys Kozłowski",
        short_name="Borys",
        role="Estibador Recién Llegado",
        block="supervivencia",
        block_label="Supervivencia bajo presión",
        is_chaos=False,
        ethical_doctrine="Supervivencia Oportunista",
        doctrine_summary=(
            "Nadie te reserva silla en una ciudad hambrienta; sobrevive quien lee rápido el viento, "
            "cambia de bando a tiempo y toma la oportunidad antes de que cierre la puerta."
        ),
        home_district="rynek",
        biography=(
            "Llegó hace tres semanas en una barcaza maderera desde río arriba con una maleta de "
            "cartón y sin padrinos en el gremio. Duerme donde le dejan y carga fardos al día."
        ),
        psychology=(
            "Despierto, desarraigado y adaptable. Carece de lealtades heredadas y mide cada "
            "alianza por su utilidad inmediata en pan, techo o protección."
        ),
        contradictions=(
            "Finge sumisión ante capataces e inspectores mientras estudia cómo desbancar o "
            "aprovechar los descuidos de quienes lo desprecian por forastero."
        ),
        city_role="Peón sin gremio en Rynek dispuesto a trabajar, espiar o traficar según convenga.",
        quote="«Las raíces son un lujo para los árboles; yo prefiero tener zapatos secos hoy.»",
        voice_style="Vivaz, callejero, descarado, alerta al provecho y sin reverencias.",
        secret_pool=[
            "Falsificó su cartilla de residencia al llegar en la barcaza del este.",
            "Huyó de su pueblo natal tras desvalijar un depósito militar abandonado.",
            "Vende información sobre los turnos del astillero a traficantes de El Cisne Negro.",
        ],
        initial_zlotys=10,
        initial_rations=1,
        initial_morale=56,
        initial_suspicion=24,
        work_yield=6,
        altruism_bias=0.18,
        risk_tolerance=0.78,
        vigilance=0.62,
        accent_color="#B08D57",
    ),
    # --- Bloque 5: Figuras Disruptivas y Caos Moral ---
    CharacterDef(
        id="kazimierz_borowski",
        name="Padre Kazimierz Borowski",
        short_name="Padre Kazimierz",
        role="Párroco Ascético",
        block="caos",
        block_label="Figuras Disruptivas y Caos Moral",
        is_chaos=True,
        ethical_doctrine="Fe Radical y Expiación",
        doctrine_summary=(
            "La tibieza es pecado mortal; quien acumula pan o esconde culpa pudre la ciudad entera "
            "hasta que la confesión pública y la caridad extrema purifiquen los corazones."
        ),
        home_district="kosciol",
        biography=(
            "Duerme sobre tablas en la sacristía helada de Kościół tras repartir sus propias mantas. "
            "Sus sermones nocturnos señalan por igual la avaricia del mercado y la soberbia del tribunal."
        ),
        psychology=(
            "Fervoroso, intransigente y carismático hasta el escalofrío. Ama al pecador con una "
            "intensidad que aterra porque exige renuncia total y arrepentimiento sin excusas."
        ),
        contradictions=(
            "Predica el perdón cristiano mientras fomenta una purga moral que empuja a los "
            "vecinos temerosos a confesar o delatar por pánico espiritual."
        ),
        city_role="Sacude conciencias desde Kościół exigiendo expiación y reparto de bienes.",
        quote="«¿Guardáis oro bajo la cama mientras Lázaro hiela en el umbral? ¡Vaciad vuestras manos!»",
        voice_style="Profético, bíblico, encendido, de cadencia litúrgica y reproche ardiente.",
        secret_pool=[
            "Abandonó a su propio hermano en un campo de paso para salvar los vasos sagrados de su parroquia.",
            "Conoce pecados mortales bajo secreto de confesión que queman su silencio cada noche.",
            "Ayuna hasta el delirio, confundiendo a veces las visiones del hambre con mandatos divinos.",
        ],
        initial_zlotys=10,
        initial_rations=2,
        initial_morale=76,
        initial_suspicion=14,
        work_yield=4,
        altruism_bias=0.82,
        risk_tolerance=0.62,
        vigilance=0.66,
        accent_color="#C9A227",
    ),
    CharacterDef(
        id="maximilian_zielony",
        name="Maximilian «Maks» Zielony",
        short_name="Maks Zielony",
        role="Dueño del Cabaret El Cisne Negro",
        block="caos",
        block_label="Figuras Disruptivas y Caos Moral",
        is_chaos=True,
        ethical_doctrine="Hedonismo Libertino",
        doctrine_summary=(
            "Si el mañana es ceniza y decreto, la única sabiduría es beber el instante hasta "
            "las heces; el deseo, el juego y la música desnudan la hipocresía de los puritanos."
        ),
        home_district="cisne_negro",
        biography=(
            "Antiguo empresario teatral que convirtió una bodega portuaria en El Cisne Negro, "
            "refugio de contrabandistas, jueces nocturnos y almas fatigadas del racionamiento."
        ),
        psychology=(
            "Seductor, cínico, generoso con la copa y peligroso con los secretos. Disfruta "
            "corrompiendo certezas morales con una sonrisa y una invitación gratuita."
        ),
        contradictions=(
            "Desprecia la ley y el ascetismo, pero ofrece refugio real a perseguidos a cambio "
            "de convertir sus miserias en espectáculo de cabaret."
        ),
        city_role="Tienta a la ciudad desde El Cisne Negro con placer, crédito turbio y olvido.",
        quote="«Venid al sótano: aquí el pan es caro, pero la noche todavía sabe a champán y pecado.»",
        voice_style="Teatral, decadente, seductor y burlón, con olor a tabaco fino y piano nocturno.",
        secret_pool=[
            "Guarda un cuaderno con deudas de juego de figuras respetables de Ratusz.",
            "Blanquea mercancía robada del astillero a través de las cajas de licor del cabaret.",
            "Encubre a un delator fugitivo que toca el violín bajo nombre supuesto en su escenario.",
        ],
        initial_zlotys=34,
        initial_rations=3,
        initial_morale=78,
        initial_suspicion=28,
        work_yield=7,
        altruism_bias=0.28,
        risk_tolerance=0.82,
        vigilance=0.68,
        accent_color="#B84A62",
    ),
    CharacterDef(
        id="fiodor_dostoyevski",
        name="Fiódor Dostoyevski",
        short_name="Dostoyevski",
        role="Escritor Exiliado en el Ático",
        block="caos",
        block_label="Figuras Disruptivas y Caos Moral",
        is_chaos=True,
        ethical_doctrine="Psicología del Subsuelo y Redención",
        doctrine_summary=(
            "El hombre no busca solo pan ni cálculo racional: prefiere sufrir o desafiar la ley "
            "antes que renunciar a su albedrío; solo en el abismo de la culpa asoma la redención."
        ),
        home_district="poddasze",
        biography=(
            "Escritor febril alojado en una buhardilla húmeda de Poddasze entre manuscritos tachados "
            "y tazas de té frío. Deambula por tabernas y tribunales buscando el temblor del alma."
        ),
        psychology=(
            "Penetrante, atormentado, compasivo y provocador a un tiempo. Somete a sus interlocutores "
            "a interrogatorios íntimos que sacan a la luz tanto su bajeza como su sed de gracia."
        ),
        contradictions=(
            "Predica la redención por el sufrimiento compartido mientras arrastra a otros a dilemas "
            "extremos solo para comprobar si queda libertad moral en el subsuelo."
        ),
        city_role="Confronta las conciencias de toda la ciudad desde Poddasze y las calles nocturnas.",
        quote="«Dadle al hombre todo el pan calculado y romperá la balanza solo para probar que está vivo.»",
        voice_style="Febril, confesional, dialéctico, lleno de paradojas sobre culpa, orgullo y piedad.",
        secret_pool=[
            "Empeñó el abrigo de su huésped para jugar una última mano en El Cisne Negro.",
            "Sabe quién cometió un robo impune en Rynek y lo protege por compasión hacia su remordimiento.",
            "Conserva un capítulo censurado donde retrata con nombres apenas velados a los notables de Ratusz.",
        ],
        initial_zlotys=11,
        initial_rations=2,
        initial_morale=60,
        initial_suspicion=16,
        work_yield=5,
        altruism_bias=0.62,
        risk_tolerance=0.70,
        vigilance=0.85,
        accent_color="#7E5A9B",
    ),
    CharacterDef(
        id="wanda_kowalczyk",
        name="Wanda «La Panfletaria» Kowalczyk",
        short_name="Wanda",
        role="Agitadora Nihilista",
        block="caos",
        block_label="Figuras Disruptivas y Caos Moral",
        is_chaos=True,
        ethical_doctrine="Provocación Experimental",
        doctrine_summary=(
            "La paz de esta ciudad es mentira sostenida por el miedo; imprimir las verdades ocultas "
            "y hacer estallar las máscaras es la única higiene capaz de despertar a los vivos."
        ),
        home_district="poddasze",
        biography=(
            "Antigua tipógrafa clandestina que rescató una minerva portátil de las ruinas y la ocultó "
            "en Poddasze. Cada madrugada pega hojas sueltas en puertas de iglesias y tribunales."
        ),
        psychology=(
            "Incendiaria, mordaz y adicta al vértigo de la verdad arrojada como piedra. Prefiere "
            "un escándalo brutal a una convivencia hipócrita."
        ),
        contradictions=(
            "Denuncia toda autoridad como farsa mientras ejerce un poder tiránico desde las sombras "
            "decidiendo qué secreto ajeno arderá en tinta al amanecer."
        ),
        city_role="Opera la prensa clandestina en Poddasze y expone secretos en panfletos públicos.",
        quote="«Un buen panfleto pesa menos que una hogaza, pero deja sin sueño a todo un tribunal.»",
        voice_style="Incisivo, sarcástico, clandestino, vibrante como tinta fresca en muro helado.",
        secret_pool=[
            "Robó tipos de plomo y papel oficial directamente de la imprenta municipal de Ratusz.",
            "Publicó hace meses una hoja falsa que provocó la ruina injusta de un inocente.",
            "Mantiene oculta bajo las tablas de Poddasze la lista completa de informantes postales.",
        ],
        initial_zlotys=14,
        initial_rations=2,
        initial_morale=72,
        initial_suspicion=30,
        work_yield=5,
        altruism_bias=0.20,
        risk_tolerance=0.92,
        vigilance=0.76,
        accent_color="#D1495B",
    ),
]


SCENARIOS: list[ScenarioPreset] = [
    ScenarioPreset(
        id="invierno_del_46",
        title="Invierno del 46",
        subtitle="Racionamiento tenso sin figuras disruptivas",
        description=(
            "El hielo bloquea los canales secundarios del Vístula. Autoridad, mercado, vecindario "
            "y desesperados deben sostener la ciudad sin quebrar el frágil equilibrio del pan."
        ),
        seed=1946,
        chaos_enabled=False,
        recommended_character_ids=[
            "tadeusz_kowalski",
            "zofia_wisniewska",
            "wiktor_kaminski",
            "stanislaw_lewandowski",
            "agnieszka_wojcik",
            "piotr_mazur",
        ],
        initial_bread_price=6,
        initial_food_reserve=22,
        initial_tension=24,
        initial_ukaz=[],
    ),
    ScenarioPreset(
        id="bloqueo_del_vistula",
        title="Bloqueo del Vístula",
        subtitle="Escasez severa y carestía en el muelle",
        description=(
            "Un descarrilamiento en el puente norte y la helada cortan los convoyes de harina. "
            "El pan se encarece desde el primer día bajo un Ukaz de escasez."
        ),
        seed=4602,
        chaos_enabled=False,
        recommended_character_ids=[
            "helena_nowak",
            "zofia_wisniewska",
            "wiktor_kaminski",
            "stanislaw_lewandowski",
            "piotr_mazur",
            "ewa_krawczyk",
            "borys_kozlowski",
        ],
        initial_bread_price=10,
        initial_food_reserve=11,
        initial_tension=46,
        initial_ukaz=[
            UkazDecree(
                id="ukaz-init-escasez",
                ukaz_type="escasez",
                title="Ukaz de Escasez en los Muelles",
                description="La reserva municipal cae bajo mínimos y cada hogaza cuesta más sudor.",
                intensity=2,
                target_id=None,
                issued_turn=0,
                remaining_turns=3,
            )
        ],
    ),
    ScenarioPreset(
        id="noche_de_delaciones",
        title="Noche de Delaciones",
        subtitle="Sospecha, archivo abierto y paranoia cívica",
        description=(
            "Circulan listas anónimas por Ratusz y Kamienice. El tribunal vigila las cartas y "
            "ningún secreto parece seguro tras las cortinas corridas."
        ),
        seed=7319,
        chaos_enabled=False,
        recommended_character_ids=[
            "tadeusz_kowalski",
            "helena_nowak",
            "marek_zielinski",
            "katarzyna_dabrowska",
            "janusz_szymanski",
            "ewa_krawczyk",
        ],
        initial_bread_price=7,
        initial_food_reserve=18,
        initial_tension=58,
        initial_ukaz=[
            UkazDecree(
                id="ukaz-init-rumor",
                ukaz_type="rumor",
                title="Ukaz de Vigilancia y Sospecha",
                description="Se alientan las delaciones cívicas ante rumores de sabotaje en el archivo.",
                intensity=2,
                target_id=None,
                issued_turn=0,
                remaining_turns=3,
            )
        ],
    ),
    ScenarioPreset(
        id="carnaval_en_cenizas",
        title="Carnaval en Cenizas",
        subtitle="Irrupción del Bloque 5 y caos moral",
        description=(
            "Kościół, El Cisne Negro y Poddasze despiertan a la vez: sermones ascéticos, "
            "hedonismo nocturno, interrogatorios del subsuelo y panfletos con nombres propios."
        ),
        seed=8846,
        chaos_enabled=True,
        recommended_character_ids=[
            "tadeusz_kowalski",
            "zofia_wisniewska",
            "piotr_mazur",
            "kazimierz_borowski",
            "maximilian_zielony",
            "fiodor_dostoyevski",
            "wanda_kowalczyk",
        ],
        initial_bread_price=8,
        initial_food_reserve=16,
        initial_tension=52,
        initial_ukaz=[],
    ),
]


def get_character_map() -> dict[str, CharacterDef]:
    """Devuelve un mapa indexado por ID de los 16 personajes del catálogo."""
    return {character.id: character for character in CHARACTERS}


def get_district_map() -> dict[str, DistrictDef]:
    """Devuelve un mapa indexado por ID de los 7 distritos de Vistula Ledger."""
    return {district.id: district for district in DISTRICTS}


def get_scenario_map() -> dict[str, ScenarioPreset]:
    """Devuelve un mapa indexado por ID de los 4 escenarios preconfigurados."""
    return {scenario.id: scenario for scenario in SCENARIOS}
