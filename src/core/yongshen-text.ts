import type { TianGan } from "../models/tiangan.ts";
import { wuxingOf as ganWuXing } from "../models/tiangan.ts";
import type { WuXing } from "../models/wuxing.ts";
import type { Pattern } from "../schools/pattern-engine.ts";
import { PatternEngine } from "../schools/pattern-engine.ts";
import { shiShenRoleLabel } from "./yongshen-helpers.ts";
import { chineseOf as wxChinese, generates } from "../models/wuxing.ts";

export function patternYongText(args: {
  pattern: Pattern;
  isStrong: boolean;
  yong: WuXing;
  dayWX: WuXing;
  foodWX: WuXing;
  wealthWX: WuXing;
  officerWX: WuXing;
  printWX: WuXing;
  /** 格神五行是否出现在年、月、时干。没透时文案只能说「藏」。 */
  godRevealed: boolean;
}): { method: string; disease: string; medicine: string; reasoning: string } {
  const { pattern, isStrong, yong, dayWX, foodWX, wealthWX, officerWX, printWX, godRevealed } = args;
  const state = (god: string, revealed: string) => (godRevealed ? revealed : `${god}藏而未透`);
  const patName = PatternEngine.patternLabel(pattern);
  const strengthTag = isStrong ? "身强" : "身弱";
  const role = shiShenRoleLabel(yong, dayWX);

  switch (`${pattern}:${isStrong}`) {
    case "qiSha:true":
      if (role === "食伤") {
        return {
          method: `${patName}·食神制杀`,
          disease: `${state("七杀", "七杀透旺")}，日主有力担之`,
          medicine: `${wxChinese(yong)}（${role}）制杀，以才艺规则化压力`,
          reasoning: `用神${wxChinese(yong)}：身强七杀，食神制杀成权`,
        };
      }
      return {
        method: `${patName}·杀重身强`,
        disease: `${state("七杀", "七杀透")}，日主有力`,
        medicine: `${wxChinese(yong)}（${role}）应对杀气，稳住身强担杀之局`,
        reasoning: `用神${wxChinese(yong)}：身强七杀，借${role}调衡压力`,
      };
    case "qiSha:false":
      if (role === "印") {
        return {
          method: `${patName}·杀印相生`,
          disease: "七杀克身，日主力薄难当",
          medicine: `${wxChinese(yong)}（${role}）化杀生身，压力转为资质与庇护`,
          reasoning: `用神${wxChinese(yong)}：煞重身轻，转而就印`,
        };
      }
      if (role === "食伤") {
        return {
          method: `${patName}·食神制杀`,
          disease: "七杀克身，转用食伤制杀",
          medicine: `${wxChinese(yong)}（${role}）制杀夺权，化压力为表达和才华`,
          reasoning: `用神${wxChinese(yong)}：煞重身轻，借食伤制杀缓压`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: "七杀克身，日主力薄难当",
        medicine: `${wxChinese(yong)}（${role}）应对杀气`,
        reasoning: `用神${wxChinese(yong)}：身弱借${role}力`,
      };

    case "zhengGuan:true":
      if (role === "财") {
        return {
          method: `${patName}·财官并美`,
          disease: `${state("正官", "正官透清")}，日主有力`,
          medicine: `${wxChinese(yong)}（${role}）生官护格，身强担官`,
          reasoning: `用神${wxChinese(yong)}：身强正官喜财生`,
        };
      }
      return {
        method: `${patName}·身强用${role}`,
        disease: `${state("正官", "正官透清")}，日主有力`,
        medicine: `${wxChinese(yong)}（${role}）护持官格`,
        reasoning: `用神${wxChinese(yong)}：身强正官借${role}成局`,
      };
    case "zhengGuan:false":
      if (role === "印") {
        return {
          method: `${patName}·官印相生`,
          disease: `${state("正官", "正官透压身")}，日主力薄`,
          medicine: `${wxChinese(yong)}（${role}）化官生身，化约束为名誉`,
          reasoning: `用神${wxChinese(yong)}：身弱官重，印通关`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: `${state("正官", "正官透压身")}，日主力薄`,
        medicine: `${wxChinese(yong)}（${role}）承接官气，缓解约束压力`,
        reasoning: `用神${wxChinese(yong)}：身弱官重，借${role}周旋`,
      };

    case "shangGuan:true":
      if (role === "财") {
        return {
          method: `${patName}·伤官生财`,
          disease: `${state("伤官", "伤官透旺")}，日主有余`,
          medicine: `${wxChinese(yong)}（${role}）承接伤官之气，才华化资源`,
          reasoning: `用神${wxChinese(yong)}：身强伤官，顺流生财`,
        };
      }
      if (role === "官杀") {
        return {
          method: `${patName}·金水用官`,
          disease: "金水伤官身寒，需官杀暖局",
          medicine: `${wxChinese(yong)}（${role}）克金兼调候`,
          reasoning: `用神${wxChinese(yong)}：金水伤官喜见官`,
        };
      }
      return {
        method: `${patName}·身强用${role}`,
        disease: `${state("伤官", "伤官透秀")}，身强有余`,
        medicine: `${wxChinese(yong)}（${role}）疏导伤官之气`,
        reasoning: `用神${wxChinese(yong)}：身强伤官，以${role}顺势调衡`,
      };
    case "shangGuan:false":
      if (role === "印") {
        return {
          method: `${patName}·伤官佩印`,
          disease: "伤官泄身太过，日主力薄",
          medicine: `${wxChinese(yong)}（${role}）制伤扶身，既克伤官之泄又生日主之根`,
          reasoning: `用神${wxChinese(yong)}：身弱伤官，印双用——制泄兼扶`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: "伤官泄身太过，日主力薄",
        medicine: `${wxChinese(yong)}（${role}）应对伤官泄身`,
        reasoning: `用神${wxChinese(yong)}：身弱伤官，借${role}稳住日主`,
      };

    case "shiShen:true":
      if (role === "财") {
        return {
          method: `${patName}·食神生财`,
          disease: `${state("食神", "食神透旺")}，身强有余`,
          medicine: `${wxChinese(yong)}（${role}）承接食神之秀`,
          reasoning: `用神${wxChinese(yong)}：身强食神，食生财顺流`,
        };
      }
      return {
        method: `${patName}·身强用${role}`,
        disease: `${state("食神", "食神透秀")}，身强有余`,
        medicine: `${wxChinese(yong)}（${role}）疏导食神之秀`,
        reasoning: `用神${wxChinese(yong)}：身强食神，以${role}承接才华`,
      };
    case "shiShen:false":
      if (role === "印") {
        return {
          method: `${patName}·食神佩印`,
          disease: "食神泄身，日主力薄",
          medicine: `${wxChinese(yong)}（${role}）收泄护身`,
          reasoning: `用神${wxChinese(yong)}：身弱食神，印扶日主`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: "食神泄身，日主力薄",
        medicine: `${wxChinese(yong)}（${role}）缓解食神泄身`,
        reasoning: `用神${wxChinese(yong)}：身弱食神，借${role}回收元气`,
      };

    case "zhengYin:true":
    case "pianYin:true":
      if (role === "财") {
        return {
          method: `${patName}·财损印`,
          disease: "印星过旺生身，过度保护反致依赖",
          medicine: `${wxChinese(yong)}（${role}）克印，从依赖走向独立行动`,
          reasoning: `用神${wxChinese(yong)}：印重用财损`,
        };
      }
      if (role === "食伤") {
        return {
          method: `${patName}·印重泄秀`,
          disease: "印重身强，需要发泄",
          medicine: `${wxChinese(yong)}（${role}）泄身之余气`,
          reasoning: `用神${wxChinese(yong)}：印重用食泄秀`,
        };
      }
      return {
        method: `${patName}·身强用${role}`,
        disease: godRevealed ? "印透身强" : "印星藏而未透，身强",
        medicine: `${wxChinese(yong)}（${role}）疏导印旺之势`,
        reasoning: `用神${wxChinese(yong)}：印旺身强，借${role}调衡`,
      };
    case "zhengYin:false":
    case "pianYin:false":
      if (role === "官杀") {
        return {
          method: `${patName}·官印相生`,
          disease: "日主力薄，需官杀生印再生身",
          medicine: `${wxChinese(yong)}（${role}）生印扶身，一气贯通`,
          reasoning: `用神${wxChinese(yong)}：官印相生，化敌为友`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: `${state("印星", "印透生身")}，日主得助`,
        medicine: `${wxChinese(yong)}（${role}）生身扶弱`,
        reasoning: `用神${wxChinese(yong)}：印弱身轻，借${role}扶日主`,
      };

    case "zhengCai:true":
    case "pianCai:true":
      if (role === "食伤") {
        return {
          method: `${patName}·食伤生财`,
          disease: godRevealed ? "财透身强，食伤为源" : "财星藏而未透，身强以食伤为源",
          medicine: `${wxChinese(yong)}（${role}）生财，才气换资产`,
          reasoning: `用神${wxChinese(yong)}：身强取食伤生财`,
        };
      }
      return {
        method: `${patName}·身强用${role}`,
        disease: godRevealed ? "财透身强，担运自如" : "财星藏而未透，身强担运自如",
        medicine: `${wxChinese(yong)}（${role}）护持财局`,
        reasoning: `用神${wxChinese(yong)}：身强${godRevealed ? "财透" : "财藏"}，借${role}成事`,
      };
    case "zhengCai:false":
    case "pianCai:false":
      if (role === "官杀") {
        return {
          method: `${patName}·财官相生`,
          disease: `${state("财星", "财透旺")}但身弱，取官杀制身反制化`,
          medicine: `${wxChinese(yong)}（${role}）泄财而制身`,
          reasoning: `用神${wxChinese(yong)}：身弱取官杀理序`,
        };
      }
      if (role === "印") {
        return {
          method: `${patName}·印护日主`,
          disease: godRevealed ? "财透旺压身，日主靠印星养气扶根" : "财星藏而未透，身弱需印星养气扶根",
          medicine: `${wxChinese(yong)}（${role}）生日主，把财的压力化为吸收资源`,
          reasoning: `用神${wxChinese(yong)}：身弱取印生身扶日主`,
        };
      }
      if (role === "比劫") {
        return {
          method: `${patName}·比劫护身`,
          disease: "财多压身，日主承接不住",
          medicine: `${wxChinese(yong)}（${role}）帮身扛财`,
          reasoning: `用神${wxChinese(yong)}：财多身弱，先稳自身`,
        };
      }
      return {
        method: `${patName}·身弱用${role}`,
        disease: "财多压身，日主承接不住",
        medicine: `${wxChinese(yong)}（${role}）缓冲财压`,
        reasoning: `用神${wxChinese(yong)}：财多身弱，借${role}分担压力`,
      };

    case "yangRen:true":
    case "yangRen:false":
      if (role === "官杀") {
        return {
          method: `${patName}·刃用官杀`,
          disease: "月刃极旺，必需官杀制之",
          medicine: `${wxChinese(yong)}（${role}）制刃`,
          reasoning: `用神${wxChinese(yong)}：阳刃合官`,
        };
      }
      return {
        method: `${patName}·刃用${role}`,
        disease: "月刃极旺，必需官杀制之",
        medicine: `${wxChinese(yong)}（${role}）应对刃旺之气`,
        reasoning: `用神${wxChinese(yong)}：阳刃过旺，借${role}调衡`,
      };

    default:
      return {
        method: `${patName}·${strengthTag}格局取用`,
        disease: `成${patName}（${strengthTag}）`,
        medicine: `用${wxChinese(yong)}护格`,
        reasoning: `用神${wxChinese(yong)}：格局为先`,
      };
  }
}

export function compositeYongText(args: {
  pattern: Pattern;
  yong: WuXing;
  dayMaster: TianGan;
}): { disease: string; medicine: string; reasoning: string } {
  const { pattern, yong, dayMaster } = args;
  const dayWX = ganWuXing(dayMaster);
  const foodWX = generates(dayWX);
  const role = shiShenRoleLabel(yong, dayWX);

  switch (pattern) {
    case "shangGuanPeiYin": {
      const medicine = role === "印" ? `${wxChinese(yong)}（${role}）制伤护身` : `${wxChinese(yong)}（${role}）应对伤官泄气`;
      return {
        disease: "伤官透旺，需要印星收束锋芒、护住日主",
        medicine,
        reasoning: role === "印"
          ? `用神${wxChinese(yong)}：伤官透旺需印制，印既克伤护身又显学识`
          : `用神${wxChinese(yong)}：伤官透旺，借${role}收束其泄`,
      };
    }
    case "shiShenZhiSha": {
      const medicine = role === "食伤" ? `${wxChinese(yong)}（${role}）制杀，以才艺规则化解压力` : `${wxChinese(yong)}（${role}）应对杀气`;
      return {
        disease: "七杀透出成压力，需要食神制杀成权",
        medicine,
        reasoning: role === "食伤"
          ? `用神${wxChinese(yong)}：食神与七杀匹力，以柔克刚`
          : `用神${wxChinese(yong)}：七杀成压，借${role}化解`,
      };
    }
    case "shaYinXiangSheng": {
      const medicine = role === "印" ? `${wxChinese(yong)}（${role}）承接官杀之气，化压力为资源` : `${wxChinese(yong)}（${role}）应对杀气`;
      return {
        disease: "官杀重而压身，需要印星化杀生身",
        medicine,
        reasoning: role === "印"
          ? `用神${wxChinese(yong)}：官杀重有印化，压力转为资源`
          : `用神${wxChinese(yong)}：官杀重，借${role}承压转化`,
      };
    }
    case "guanYinXiangSheng": {
      const medicine = role === "印" ? `${wxChinese(yong)}（${role}）承官生身，使秩序化为名誉` : `${wxChinese(yong)}（${role}）承接官气`;
      return {
        disease: "正官透而需印承接，避免官星只成约束",
        medicine,
        reasoning: role === "印"
          ? `用神${wxChinese(yong)}：官星得印相生，化为权威名誉`
          : `用神${wxChinese(yong)}：官星成势，借${role}承接`,
      };
    }
    case "caiGuanXiangSheng": {
      const medicine = role === "官杀" ? `${wxChinese(yong)}（${role}）承财成事业秩序` : `${wxChinese(yong)}（${role}）应对财官相连之势`;
      return {
        disease: "财官相连，关键在官星成用而不被伤官冲破",
        medicine,
        reasoning: role === "官杀"
          ? `用神${wxChinese(yong)}：财生官旺，事业物质相辅`
          : `用神${wxChinese(yong)}：财官相连，借${role}稳住结构`,
      };
    }
    case "caiZiRuoSha": {
      const medicine = role === "财" ? `${wxChinese(yong)}（${role}）滋弱杀，使杀星有源可用` : `${wxChinese(yong)}（${role}）扶助弱杀成用`;
      return {
        disease: "七杀偏弱，单独难以成用，需要财星滋杀",
        medicine,
        reasoning: role === "财" ? `用神${wxChinese(yong)}：七杀弱需财滋` : `用神${wxChinese(yong)}：七杀偏弱，借${role}扶助`,
      };
    }
    case "muWuTongXin":
      return {
        disease: "印比同旺，财官弱，逆制反伤格局气势",
        medicine: `${wxChinese(yong)}（${role}）${yong === foodWX ? "泄秀" : "顺印比同心之势"}`,
        reasoning: `用神${wxChinese(yong)}：印比同心，顺势泄秀最佳`,
      };
    case "quGuanLiuSha": {
      const medicine = role === "食伤" ? `${wxChinese(yong)}（${role}）去混留清，使官杀有序` : `${wxChinese(yong)}（${role}）梳理官杀混杂`;
      return {
        disease: "官杀混杂，清浊不分，需要食伤制化其一",
        medicine,
        reasoning: role === "食伤"
          ? `用神${wxChinese(yong)}：官杀混杂取食制其一，留清去浊`
          : `用神${wxChinese(yong)}：官杀混杂，借${role}理顺结构`,
      };
    }
    case "shangGuanShangJin": {
      let medicine: string;
      if (role === "财") {
        medicine = `${wxChinese(yong)}（${role}）承接伤官之气，使才华落到成果`;
      } else if (role === "印") {
        medicine = `${wxChinese(yong)}（${role}）护身收锋，使才华不过度耗身`;
      } else {
        medicine = `${wxChinese(yong)}（${role}）收束伤官之势`;
      }
      return {
        disease: "伤官纯透无官杀混，关键在才华有承接而不杂乱",
        medicine,
        reasoning: `用神${wxChinese(yong)}：伤官纯透无官杀混，才华自显，身强用财、身弱用印`,
      };
    }
    default:
      return {
        disease: "配合格成立，结构取用优先于通关与病药",
        medicine: `${wxChinese(yong)}（${role}）护持配合格`,
        reasoning: `用神${wxChinese(yong)}：按配合格主用神取用`,
      };
  }
}
